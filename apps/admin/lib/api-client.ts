import type { ApiResponse } from '@repo/types';
import { getAdminApiBase } from './api-base';
import { createRequestId, logApiRequest } from './api/logger';
import { getAdminAccessToken, hydrateAdminAuthStore, useAdminAuthStore } from './auth-store';
import { currentAdminReturnPath } from './auth/safe-redirect';

const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_GET_RETRIES = 2;
const RETRYABLE_STATUSES = new Set([502, 503, 504]);

/**
 * Matches the API's `ADMIN_SESSION_TTL_MS` (180 days).
 *
 * This is only a UX hint that lets middleware avoid a pointless round-trip; it
 * is never authentication. The real session lives in the HttpOnly
 * `admin_refresh_token` cookie and is re-validated server-side on every
 * request, so a forged or stale presence cookie grants exactly nothing.
 */
export const ADMIN_PRESENCE_MAX_AGE_SEC = 180 * 24 * 3600;
export const ADMIN_PRESENCE_COOKIE = 'admin_presence';
const LEGACY_SESSION_COOKIE = 'admin_session';

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableMethod(method: string) {
  return method === 'GET' || method === 'HEAD';
}

const ADMIN_PREFIX = '/admin';

export class ApiError extends Error {
  constructor(
    message: string,
    public code: string,
    public status: number,
    public details?: { field: string; message: string }[],
    public meta?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function isAuthFailure(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.status === 401) return true;
  if (error.code === 'SESSION_EXPIRED') return true;
  return false;
}

/**
 * The caller is authenticated but their role does not carry the permission.
 *
 * Deliberately distinct from `isAuthFailure`: a 403 must never bounce the user
 * to the login screen. They are signed in correctly; sending them back to a
 * login form they will pass and then fail again is the 403 loop this guards
 * against. Step-up 403s are excluded — those are re-authentication prompts, not
 * authorization failures.
 */
export function isPermissionDenied(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.status !== 403) return false;
  return !isStepUpRequired(error);
}

/**
 * A sensitive operation was refused because the caller has not re-authenticated
 * recently. Distinct from an ordinary 403: the UI should open the step-up
 * dialog and let the user retry, not tell them they lack permission.
 */
export function isStepUpRequired(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.status !== 403) return false;
  return error.code === 'STEP_UP_REQUIRED' || /confirm your password/i.test(error.message);
}

/**
 * Field-level detail the API attached to a validation/conflict response,
 * e.g. "Selling price cannot be negative". Appended to the headline so the
 * operator sees which field to fix, not just "Some product fields are invalid".
 */
function fieldDetailSuffix(error: ApiError): string {
  const rawDetails = error.details;
  const details = (Array.isArray(rawDetails) ? rawDetails : [])
    .filter((d): d is { field: string; message: string } => !!d && typeof d === 'object' && typeof d.message === 'string')
    .filter((d) => d.message.trim());
  if (!details.length) return '';
  const unique = [...new Set(details.map((d) => d.message.trim()))];
  const joined = unique.slice(0, 3).join(' ');
  return error.message && error.message.trim() !== joined ? ` — ${joined}` : '';
}

/** Human-readable message for React Query / ErrorState. */
export function getQueryErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return error.message;
    if (error.status === 400 || error.status === 409 || error.status === 422) {
      return `${error.message || `Request failed (${error.status}).`}${fieldDetailSuffix(error)}`;
    }
    if (error.status === 401 || error.code === 'SESSION_EXPIRED') {
      return 'Session expired — please sign in again.';
    }
    if (error.status === 403) {
      if (error.message && !/^request failed/i.test(error.message)) return error.message;
      return 'You do not have permission for this action.';
    }
    if (error.status === 404) return error.message || 'Resource not found (404).';
    if (error.status >= 500) {
      // Operators see a short, actionable line; the diagnostic detail stays
      // in the console via logApiRequest. 502/503/504 are what an API
      // restart mid-save looks like from the browser (every deploy restarts
      // the API), so "retry" is the right instruction.
      if (error.status === 502 || error.status === 503 || error.status === 504) {
        return 'The server is restarting or unavailable. Wait a moment and retry.';
      }
      return `Server error (${error.status}). Please retry.`;
    }
    return error.message || `Request failed (${error.status}).`;
  }
  if (error instanceof Error && error.message) {
    if (/failed to fetch|networkerror|load failed/i.test(error.message)) {
      return `Cannot reach API at ${getAdminApiBase()}. Check NEXT_PUBLIC_API_URL / Railway API health.`;
    }
    return error.message;
  }
  return 'Something went wrong.';
}

function clearLegacySessionCookie(): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${LEGACY_SESSION_COOKIE}=; path=/; max-age=0`;
}

export function setAuthToken(token: string): void {
  useAdminAuthStore.getState().setAccessToken(token);
  if (typeof window !== 'undefined') window.localStorage.setItem('admin_access_token', token);
  if (typeof document !== 'undefined') {
    clearLegacySessionCookie();
    document.cookie = `${ADMIN_PRESENCE_COOKIE}=1; path=/; max-age=${ADMIN_PRESENCE_MAX_AGE_SEC}; SameSite=Lax`;
  }
}

export function clearAuthToken(): void {
  useAdminAuthStore.getState().clear();
  if (typeof window !== 'undefined') window.localStorage.removeItem('admin_access_token');
  if (typeof document !== 'undefined') {
    document.cookie = `${ADMIN_PRESENCE_COOKIE}=; path=/; max-age=0`;
    clearLegacySessionCookie();
  }
}

export function hydrateAuthFromStorage(): void {
  if (typeof window === 'undefined') return;
  hydrateAdminAuthStore();
  const upstream = process.env.NEXT_PUBLIC_API_URL ?? '';
  if (
    !window.location.hostname.includes('localhost') &&
    !window.location.hostname.includes('127.0.0.1') &&
    /localhost|127\.0\.0\.1/.test(upstream)
  ) {
    console.error(
      `[admin-api] NEXT_PUBLIC_API_URL points at ${upstream} while the admin app is on ${window.location.origin}. Set NEXT_PUBLIC_API_URL to your Railway API (…/v1) and redeploy.`,
    );
  }
}

type RequestOptions = Omit<RequestInit, 'body'> & {
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined | null>;
  /** Request timeout in ms (default 30s). Prevents hung requests causing proxy 502s. */
  timeoutMs?: number;
};

/** Strip a leading `/admin` so callers never produce `/v1/admin/admin/...`. */
function normalizeAdminPath(path: string): string {
  if (path === '/admin' || path.startsWith('/admin/')) {
    return path.slice('/admin'.length) || '/';
  }
  return path.startsWith('/') ? path : `/${path}`;
}

function isAuthBootstrapPath(normalizedPath: string): boolean {
  return (
    normalizedPath === '/auth/login' ||
    normalizedPath === '/auth/refresh' ||
    normalizedPath === '/auth/logout' ||
    normalizedPath === '/auth/logout-cookie' ||
    normalizedPath.startsWith('/auth/login?') ||
    normalizedPath.startsWith('/auth/refresh?')
  );
}

function classifyNetworkFailure(detail: string): { code: string; message: string } {
  const lower = detail.toLowerCase();
  if (lower.includes('timeout') || lower.includes('aborted')) {
    return { code: 'FETCH_TIMEOUT', message: `Fetch timeout: ${detail}` };
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('load failed')) {
    return {
      code: 'NETWORK_ERROR',
      message: `Network error reaching ${getAdminApiBase()}: ${detail}. Often caused by proxy body/encoding mismatch or a dropped connection.`,
    };
  }
  if (lower.includes('decompress') || lower.includes('encoding') || lower.includes('incorrect header check')) {
    return {
      code: 'RESPONSE_DECODE_ERROR',
      message: `Response decode failed at ${getAdminApiBase()}: ${detail}. Proxy may have forwarded a bad Content-Encoding.`,
    };
  }
  return {
    code: 'NETWORK_ERROR',
    message: `Cannot reach API at ${getAdminApiBase()} (${detail}).`,
  };
}

async function parseJsonResponse<T>(response: Response): Promise<ApiResponse<T> | null> {
  let text: string;
  try {
    text = await response.text();
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Failed to read response body';
    throw new ApiError(
      `Response body unreadable from ${getAdminApiBase()} (${detail}). Likely proxy Content-Encoding mismatch or truncated body.`,
      'RESPONSE_BODY_ERROR',
      response.status || 502,
    );
  }
  if (!text) return null;
  try {
    return JSON.parse(text) as ApiResponse<T>;
  } catch {
    return null;
  }
}

/** Never let a Nest validation `message: string[]` become Error.message (non-string). */
function apiErrorMessage(json: ApiResponse<unknown> | null | undefined, fallback: string): string {
  const errMsg = json?.error?.message as unknown;
  if (typeof errMsg === 'string' && errMsg.trim()) return errMsg;
  if (Array.isArray(errMsg)) return 'Validation failed';
  return fallback;
}

function apiErrorDetails(json: ApiResponse<unknown> | null | undefined) {
  const details = json?.error?.details;
  return Array.isArray(details) ? details : undefined;
}

/**
 * Headers every mutating admin request needs to pass the server's CSRF guard.
 *
 * The guard rejects any state-changing request that carries the admin session
 * cookie without an `X-CSRF-Token` matching the readable `csrf_token` cookie.
 * This lives in one place because the refresh call previously built its headers
 * by hand and omitted the token — harmless while admin access tokens lasted
 * eight hours and refresh was rarely exercised, but fatal now that they last
 * fifteen minutes: every silent refresh would have been rejected and the admin
 * signed out mid-task, which is precisely the behaviour the long-lived session
 * design exists to eliminate.
 */
function mutatingRequestHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
  if (typeof document !== 'undefined') {
    const csrf = document.cookie.match(/(?:^|; )csrf_token=([^;]*)/)?.[1];
    if (csrf) headers['X-CSRF-Token'] = decodeURIComponent(csrf);
  }
  return headers;
}

let refreshPromise: Promise<string | null> | null = null;

/** Refresh must not outlive a normal request — see REFRESH_TIMEOUT_MS. */
const REFRESH_TIMEOUT_MS = 15_000;

async function doRefreshAdminToken(): Promise<string | null> {
  // This call used a bare fetch() with no timeout. Because every 401 awaits the
  // shared `refreshPromise` mutex below, and that mutex is only cleared in
  // .finally(), a single stalled /auth/refresh (connection accepted, response
  // never sent) left the promise permanently unsettled: every subsequent
  // request in the app then awaited a promise that could never resolve, and
  // the only escape was a hard reload. It now aborts on a deadline like every
  // other admin request, so a stalled refresh fails fast and surfaces the
  // session-expired screen instead of hanging the UI.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REFRESH_TIMEOUT_MS);
  try {
    const url = new URL(`${getAdminApiBase()}${ADMIN_PREFIX}/auth/refresh`, window.location.origin);
    const res = await fetch(url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...mutatingRequestHeaders() },
      credentials: 'include',
      body: JSON.stringify({}),
      signal: controller.signal,
    });
    const json = await parseJsonResponse<{ tokens: { accessToken: string } }>(res);
    if (!res.ok || !json?.success) return null;
    const token = json.data?.tokens?.accessToken;
    if (!token) return null;
    setAuthToken(token);
    return token;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Shared refresh mutex — concurrent 401s share one refresh call. */
export function refreshAdminAccessToken(): Promise<string | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (!refreshPromise) {
    refreshPromise = doRefreshAdminToken().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

/** @internal test helper */
export function _resetRefreshMutexForTests(): void {
  refreshPromise = null;
}

function notifySessionExpired(): void {
  if (typeof window === 'undefined') return;
  void import('./session-manager').then(({ sessionManager }) => {
    sessionManager.forceExpired({
      reason: 'unauthorized',
      returnTo: currentAdminReturnPath(),
    });
  });
}

function linkAbortSignals(primary: AbortController, external?: AbortSignal | null): void {
  if (!external) return;
  if (external.aborted) {
    primary.abort();
    return;
  }
  external.addEventListener('abort', () => primary.abort(), { once: true });
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal | null,
): Promise<Response> {
  const controller = new AbortController();
  linkAbortSignals(controller, externalSignal);

  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (controller.signal.aborted && !externalSignal?.aborted) {
      throw new ApiError(
        `Request timed out after ${timeoutMs}ms. The server may be overloaded.`,
        'TIMEOUT',
        504,
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<ApiResponse<T>> {
  const { body, params, headers: customHeaders, timeoutMs = DEFAULT_TIMEOUT_MS, signal, ...rest } = options;
  const normalizedPath = normalizeAdminPath(path);
  const requestId = createRequestId();
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const apiBase = getAdminApiBase();
  const url = new URL(`${apiBase}${ADMIN_PREFIX}${normalizedPath}`, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    });
  }

  const token = getAdminAccessToken();
  const method = (rest.method ?? 'GET').toUpperCase();
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    'X-Request-Id': requestId,
    ...customHeaders,
  };

  if (token) {
    (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
  }

  // The server's CSRF guard requires a matching csrf cookie/header pair on any
  // mutating call that carries the admin session cookie.
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    Object.assign(headers, mutatingRequestHeaders());
  }

  const fetchInit: RequestInit = {
    ...rest,
    method,
    headers,
    credentials: 'include',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  };

  let response: Response | undefined;
  let lastError: unknown;
  const maxAttempts = isRetryableMethod(method) ? MAX_GET_RETRIES + 1 : 1;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      response = await fetchWithTimeout(url.toString(), fetchInit, timeoutMs, signal);
      if (
        isRetryableMethod(method) &&
        RETRYABLE_STATUSES.has(response.status) &&
        attempt < maxAttempts - 1
      ) {
        await sleep(500 * (attempt + 1));
        continue;
      }
      break;
    } catch (err) {
      lastError = err;
      if (isRetryableMethod(method) && attempt < maxAttempts - 1) {
        await sleep(500 * (attempt + 1));
        continue;
      }
      const durationMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt);
      const detail = err instanceof Error ? err.message : 'Network error';
      logApiRequest({
        url: url.toString(),
        method,
        durationMs,
        requestId,
        error: detail,
        level: 'error',
      });
      if (err instanceof ApiError) throw err;
      const classified = classifyNetworkFailure(detail);
      throw new ApiError(classified.message, classified.code, 0);
    }
  }

  if (!response) {
    throw lastError instanceof Error ? lastError : new ApiError('Request failed', 'NETWORK_ERROR', 0);
  }

  const json = await parseJsonResponse<T>(response);

  // If access token expired but refresh cookie exists, auto-refresh once and retry.
  if (response.status === 401) {
    if (isAuthBootstrapPath(normalizedPath)) {
      // login/refresh failures must not trip sessionManager
    } else {
      const refreshed = await refreshAdminAccessToken();
      if (refreshed) {
        const retryHeaders: HeadersInit = { ...headers, Authorization: `Bearer ${refreshed}` } as never;
        let retryRes: Response;
        try {
          retryRes = await fetchWithTimeout(
            url.toString(),
            {
              ...fetchInit,
              headers: retryHeaders,
            },
            timeoutMs,
            signal,
          );
        } catch (err) {
          const detail = err instanceof Error ? err.message : 'Network error';
          if (err instanceof ApiError) throw err;
          throw new ApiError(
            `Cannot reach API at ${apiBase} (${detail}). Check NEXT_PUBLIC_API_URL / Railway API health.`,
            'NETWORK_ERROR',
            0,
          );
        }
        const retryJson = await parseJsonResponse<T>(retryRes);
        const durationMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt);
        logApiRequest({
          url: url.toString(),
          method,
          status: retryRes.status,
          durationMs,
          requestId,
          error:
            !retryRes.ok || !retryJson?.success
              ? apiErrorMessage(retryJson, `HTTP ${retryRes.status}`)
              : undefined,
        });
        if (retryRes.status === 401) {
          notifySessionExpired();
          throw new ApiError(
            apiErrorMessage(retryJson, 'Session expired'),
            'SESSION_EXPIRED',
            401,
            apiErrorDetails(retryJson),
            (retryJson?.error as { meta?: Record<string, unknown> } | undefined)?.meta,
          );
        }
        if (!retryRes.ok || !retryJson?.success) {
          throw new ApiError(
            apiErrorMessage(retryJson, `Request failed (${retryRes.status})`),
            retryJson?.error?.code ?? 'UNKNOWN_ERROR',
            retryRes.status,
            apiErrorDetails(retryJson),
            (retryJson?.error as { meta?: Record<string, unknown> } | undefined)?.meta,
          );
        }
        return retryJson;
      }

      notifySessionExpired();
      throw new ApiError(
        apiErrorMessage(json, 'Session expired'),
        'SESSION_EXPIRED',
        401,
        apiErrorDetails(json),
        (json?.error as { meta?: Record<string, unknown> } | undefined)?.meta,
      );
    }
  }

  const durationMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt);
  const failed = !response.ok || !json?.success;
  logApiRequest({
    url: url.toString(),
    method,
    status: response.status,
    durationMs,
    requestId,
    error: failed ? apiErrorMessage(json, `HTTP ${response.status}`) : undefined,
  });

  if (failed) {
    throw new ApiError(
      apiErrorMessage(
        json,
        response.status ? `Request failed (${response.status})` : 'Request failed',
      ),
      json?.error?.code ?? 'UNKNOWN_ERROR',
      response.status,
      apiErrorDetails(json),
      (json?.error as { meta?: Record<string, unknown> } | undefined)?.meta,
    );
  }

  return json;
}

export const apiClient = {
  get: <T>(path: string, params?: RequestOptions['params'], opts?: Pick<RequestOptions, 'signal' | 'timeoutMs'>) =>
    request<T>(path, { method: 'GET', params, ...opts }),

  post: <T>(path: string, body?: unknown, opts?: Pick<RequestOptions, 'signal' | 'timeoutMs'>) =>
    request<T>(path, { method: 'POST', body, ...opts }),

  put: <T>(path: string, body?: unknown, opts?: Pick<RequestOptions, 'signal' | 'timeoutMs'>) =>
    request<T>(path, { method: 'PUT', body, ...opts }),

  patch: <T>(path: string, body?: unknown, opts?: Pick<RequestOptions, 'signal' | 'timeoutMs'>) =>
    request<T>(path, { method: 'PATCH', body, ...opts }),

  delete: <T>(path: string, opts?: Pick<RequestOptions, 'signal' | 'timeoutMs'>) =>
    request<T>(path, { method: 'DELETE', ...opts }),
};
