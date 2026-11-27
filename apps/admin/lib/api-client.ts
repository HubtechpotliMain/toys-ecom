import type { ApiResponse } from '@repo/types';
import { getAdminApiBase } from './api-base';
import { ApiError, SESSION_EXPIRED } from './api/api-error';
import { createRequestId, logApiRequest } from './api/logger';
import { hydrateAdminAuthStore } from './auth-store';
import { mutatingRequestHeaders } from './auth/access-token';
import { runAuthorized } from './auth/authorized-request';
import { refreshSession } from './auth/session-refresh';

export {
  ApiError,
  isAuthFailure,
  isPermissionDenied,
  isSessionExpired,
  isStepUpRequired,
} from './api/api-error';
export {
  ADMIN_PRESENCE_COOKIE,
  ADMIN_PRESENCE_MAX_AGE_SEC,
  clearAuthToken,
  setAuthToken,
} from './auth/access-token';

const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_GET_RETRIES = 2;
const RETRYABLE_STATUSES = new Set([502, 503, 504]);

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableMethod(method: string) {
  return method === 'GET' || method === 'HEAD';
}

const ADMIN_PREFIX = '/admin';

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

/**
 * Calls made by someone who is not signed in yet (or is signing out). They are
 * sent as-is: never preceded by a token refresh and never retried after a 401,
 * because a 401 here means "wrong password", not "session expired".
 */
const PUBLIC_AUTH_PATHS = [
  '/auth/login',
  '/auth/refresh',
  '/auth/logout',
  '/auth/logout-cookie',
  '/auth/bootstrap',
  '/auth/mfa/verify',
  '/auth/mfa/recovery',
  '/auth/mfa/setup',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/invitation',
];

export function isPublicAuthPath(normalizedPath: string): boolean {
  const path = normalizedPath.split('?')[0]!;
  // `/auth/mfa/recovery-codes/...` is an authenticated settings call, not the
  // sign-in recovery step, so prefixes only match on a path-segment boundary.
  return PUBLIC_AUTH_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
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
 * Renew the access token, or `null` if that was not possible.
 *
 * Kept for callers that only need a yes/no. Anything deciding whether to sign
 * the admin out must use `refreshSession`, which says WHY it failed.
 */
export async function refreshAdminAccessToken(): Promise<string | null> {
  const result = await refreshSession();
  return result.status === 'ok' ? result.token : null;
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

  const url = new URL(`${getAdminApiBase()}${ADMIN_PREFIX}${normalizedPath}`, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    });
  }

  const method = (rest.method ?? 'GET').toUpperCase();
  const isMutation = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';
  const maxAttempts = isRetryableMethod(method) ? MAX_GET_RETRIES + 1 : 1;
  const elapsedMs = () =>
    Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt);

  /** One authenticated send, including the transport-level retries for GETs. */
  const send = async (token: string | null): Promise<Response> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Request-Id': requestId,
      ...(customHeaders as Record<string, string> | undefined),
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    // Read the CSRF cookie at send time, not once per call: a refresh between
    // the first attempt and the retry may have re-issued it.
    if (isMutation) Object.assign(headers, mutatingRequestHeaders());

    const fetchInit: RequestInit = {
      ...rest,
      method,
      headers,
      credentials: 'include',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    };

    let lastError: unknown;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const res = await fetchWithTimeout(url.toString(), fetchInit, timeoutMs, signal);
        if (
          isRetryableMethod(method) &&
          RETRYABLE_STATUSES.has(res.status) &&
          attempt < maxAttempts - 1
        ) {
          await sleep(500 * (attempt + 1));
          continue;
        }
        return res;
      } catch (err) {
        lastError = err;
        if (isRetryableMethod(method) && attempt < maxAttempts - 1) {
          await sleep(500 * (attempt + 1));
          continue;
        }
        const detail = err instanceof Error ? err.message : 'Network error';
        logApiRequest({
          url: url.toString(),
          method,
          durationMs: elapsedMs(),
          requestId,
          error: detail,
          level: 'error',
        });
        if (err instanceof ApiError) throw err;
        const classified = classifyNetworkFailure(detail);
        throw new ApiError(classified.message, classified.code, 0);
      }
    }
    throw lastError instanceof Error ? lastError : new ApiError('Request failed', 'NETWORK_ERROR', 0);
  };

  const isPublic = isPublicAuthPath(normalizedPath);
  let response = await runAuthorized(send, (res) => res.status, { isPublic });
  let json = await parseJsonResponse<T>(response);

  // The CSRF cookie is shared with the storefront on the same parent domain
  // and can be replaced or dropped underneath an open admin tab. A refresh
  // re-issues it, so recover once instead of failing the admin's save.
  if (
    response.status === 403 &&
    isMutation &&
    !isPublic &&
    /csrf/i.test(apiErrorMessage(json, ''))
  ) {
    const renewed = await refreshSession();
    if (renewed.status === 'ok') {
      response = await send(renewed.token);
      json = await parseJsonResponse<T>(response);
    }
  }

  // A 401 that survives `runAuthorized` on a signed-in route cannot happen (it
  // throws SESSION_EXPIRED); on a public route it is a failed sign-in attempt.
  if (response.status === 401 && !isPublic) {
    throw new ApiError(apiErrorMessage(json, 'Session expired'), SESSION_EXPIRED, 401);
  }

  const durationMs = elapsedMs();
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

  return json as ApiResponse<T>;
}

export const apiClient = {
  get: <T>(path: string, params?: RequestOptions['params'], opts?: Pick<RequestOptions, 'signal' | 'timeoutMs'>) =>
    request<T>(path, { method: 'GET', params, ...opts }),

  // Mutations may carry extra headers (e.g. Idempotency-Key for manual shipment updates).
  post: <T>(path: string, body?: unknown, opts?: Pick<RequestOptions, 'signal' | 'timeoutMs' | 'headers'>) =>
    request<T>(path, { method: 'POST', body, ...opts }),

  put: <T>(path: string, body?: unknown, opts?: Pick<RequestOptions, 'signal' | 'timeoutMs' | 'headers'>) =>
    request<T>(path, { method: 'PUT', body, ...opts }),

  patch: <T>(path: string, body?: unknown, opts?: Pick<RequestOptions, 'signal' | 'timeoutMs' | 'headers'>) =>
    request<T>(path, { method: 'PATCH', body, ...opts }),

  delete: <T>(path: string, opts?: Pick<RequestOptions, 'signal' | 'timeoutMs'>) =>
    request<T>(path, { method: 'DELETE', ...opts }),
};
