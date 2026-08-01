import type { ApiResponse } from '@repo/types';
import { getAdminApiBase } from './api-base';
import { createRequestId, logApiRequest } from './api/logger';
import { getAdminAccessToken, hydrateAdminAuthStore, useAdminAuthStore } from './auth-store';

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

/** Human-readable message for React Query / ErrorState. */
export function getQueryErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return error.message;
    if (error.status === 401) return 'Session expired — please sign in again.';
    if (error.status === 403) {
      // Prefer API detail (CSRF, self-approve, missing role permission, etc.)
      if (error.message && !/^request failed/i.test(error.message)) return error.message;
      return 'You do not have permission for this action.';
    }
    if (error.status === 404) return error.message || 'Resource not found (404).';
    if (error.status >= 500) {
      if (error.status === 502) {
        return (
          error.message ||
          'Request failed (502). The admin proxy lost the Railway connection — often a backend restart or truncated response during product save.'
        );
      }
      return error.message || `Server error (${error.status}).`;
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

export function setAuthToken(token: string): void {
  useAdminAuthStore.getState().setAccessToken(token);
  if (typeof window !== 'undefined') window.localStorage.setItem('admin_access_token', token);
  document.cookie = `admin_session=1; path=/; max-age=${60 * 60 * 24 * 7}; SameSite=Lax`;
}

export function clearAuthToken(): void {
  useAdminAuthStore.getState().clear();
  if (typeof window !== 'undefined') window.localStorage.removeItem('admin_access_token');
  document.cookie = 'admin_session=; path=/; max-age=0';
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

async function refreshAdminToken(): Promise<string | null> {
  try {
    const url = new URL(`${getAdminApiBase()}${ADMIN_PREFIX}/auth/refresh`, window.location.origin);
    const res = await fetch(url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      credentials: 'include',
      body: JSON.stringify({}),
    });
    const json = await parseJsonResponse<{ tokens: { accessToken: string } }>(res);
    if (!res.ok || !json?.success) return null;
    const token = json.data?.tokens?.accessToken;
    if (!token) return null;
    setAuthToken(token);
    return token;
  } catch {
    return null;
  }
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

  // CSRF guard requires X-Requested-With (or matching csrf cookie) when admin_refresh_token
  // is present. The csrf cookie is set on the API host, so admin JS often cannot read it
  // cross-subdomain — always send the header on mutating calls.
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    (headers as Record<string, string>)['X-Requested-With'] = 'XMLHttpRequest';
    if (typeof document !== 'undefined') {
      const csrf = document.cookie.match(/(?:^|; )csrf_token=([^;]*)/)?.[1];
      if (csrf) {
        (headers as Record<string, string>)['X-CSRF-Token'] = decodeURIComponent(csrf);
      }
    }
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
    const refreshed = await refreshAdminToken();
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
        error: !retryRes.ok || !retryJson?.success ? retryJson?.error?.message : undefined,
      });
      if (!retryRes.ok || !retryJson?.success) {
        throw new ApiError(
          retryJson?.error?.message ?? `Request failed (${retryRes.status})`,
          retryJson?.error?.code ?? 'UNKNOWN_ERROR',
          retryRes.status,
          retryJson?.error?.details,
          (retryJson?.error as { meta?: Record<string, unknown> } | undefined)?.meta,
        );
      }
      return retryJson;
    }
  }

  const durationMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt);
  logApiRequest({
    url: url.toString(),
    method,
    status: response.status,
    durationMs,
    requestId,
    error: !response.ok || !json?.success ? json?.error?.message : undefined,
  });

  if (!response.ok || !json?.success) {
    throw new ApiError(
      json?.error?.message ??
        (response.status ? `Request failed (${response.status})` : 'Request failed'),
      json?.error?.code ?? 'UNKNOWN_ERROR',
      response.status,
      json?.error?.details,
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
