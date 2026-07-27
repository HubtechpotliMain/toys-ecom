import type { ApiResponse } from '@repo/types';
import { getAdminApiBase } from './api-base';
import { getAdminAccessToken, useAdminAuthStore } from './auth-store';

const ADMIN_PREFIX = '/admin';

export class ApiError extends Error {
  constructor(
    message: string,
    public code: string,
    public status: number,
    public details?: { field: string; message: string }[],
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
    if (error.status >= 500) return error.message || `Server error (${error.status}).`;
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
  const token = window.localStorage.getItem('admin_access_token');
  if (token) {
    useAdminAuthStore.getState().setAccessToken(token);
  }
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
};

/** Strip a leading `/admin` so callers never produce `/v1/admin/admin/...`. */
function normalizeAdminPath(path: string): string {
  if (path === '/admin' || path.startsWith('/admin/')) {
    return path.slice('/admin'.length) || '/';
  }
  return path.startsWith('/') ? path : `/${path}`;
}

async function parseJsonResponse<T>(response: Response): Promise<ApiResponse<T> | null> {
  const text = await response.text();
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

async function request<T>(path: string, options: RequestOptions = {}): Promise<ApiResponse<T>> {
  const { body, params, headers: customHeaders, ...rest } = options;
  const normalizedPath = normalizeAdminPath(path);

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

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      ...rest,
      headers,
      credentials: 'include',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Network error';
    throw new ApiError(
      `Cannot reach API at ${apiBase} (${detail}). Check NEXT_PUBLIC_API_URL / Railway API health.`,
      'NETWORK_ERROR',
      0,
    );
  }

  const json = await parseJsonResponse<T>(response);

  // If access token expired but refresh cookie exists, auto-refresh once and retry.
  if (response.status === 401) {
    const refreshed = await refreshAdminToken();
    if (refreshed) {
      const retryHeaders: HeadersInit = { ...headers, Authorization: `Bearer ${refreshed}` } as never;
      let retryRes: Response;
      try {
        retryRes = await fetch(url.toString(), {
          ...rest,
          headers: retryHeaders,
          credentials: 'include',
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
      } catch (err) {
        const detail = err instanceof Error ? err.message : 'Network error';
        throw new ApiError(
          `Cannot reach API at ${apiBase} (${detail}). Check NEXT_PUBLIC_API_URL / Railway API health.`,
          'NETWORK_ERROR',
          0,
        );
      }
      const retryJson = await parseJsonResponse<T>(retryRes);
      if (!retryRes.ok || !retryJson?.success) {
        throw new ApiError(
          retryJson?.error?.message ?? `Request failed (${retryRes.status})`,
          retryJson?.error?.code ?? 'UNKNOWN_ERROR',
          retryRes.status,
          retryJson?.error?.details,
        );
      }
      return retryJson;
    }
  }

  if (!response.ok || !json?.success) {
    throw new ApiError(
      json?.error?.message ??
        (response.status ? `Request failed (${response.status})` : 'Request failed'),
      json?.error?.code ?? 'UNKNOWN_ERROR',
      response.status,
      json?.error?.details,
    );
  }

  return json;
}

export const apiClient = {
  get: <T>(path: string, params?: RequestOptions['params']) =>
    request<T>(path, { method: 'GET', params }),

  post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body }),

  put: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body }),

  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),

  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};
