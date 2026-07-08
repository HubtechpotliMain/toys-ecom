import type { ApiResponse } from '@repo/types';
import { getAdminAccessToken, useAdminAuthStore } from './auth-store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1';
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
}

type RequestOptions = Omit<RequestInit, 'body'> & {
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined | null>;
};

async function refreshAdminToken(): Promise<string | null> {
  try {
    const url = new URL(`${API_BASE}${ADMIN_PREFIX}/auth/refresh`);
    const res = await fetch(url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      credentials: 'include',
      body: JSON.stringify({}),
    });
    const json = (await res.json()) as ApiResponse<{ tokens: { accessToken: string } }>;
    if (!res.ok || !json.success) return null;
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

  const url = new URL(`${API_BASE}${ADMIN_PREFIX}${path}`);
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    });
  }

  const token = getAdminAccessToken();
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...customHeaders,
  };

  if (token) {
    (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
  }

  if (typeof document !== 'undefined' && rest.method && rest.method !== 'GET') {
    const csrf = document.cookie.match(/(?:^|; )csrf_token=([^;]*)/)?.[1];
    if (csrf) {
      (headers as Record<string, string>)['X-CSRF-Token'] = decodeURIComponent(csrf);
      (headers as Record<string, string>)['X-Requested-With'] = 'XMLHttpRequest';
    }
  }

  const response = await fetch(url.toString(), {
    ...rest,
    headers,
    credentials: 'include',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const json = (await response.json()) as ApiResponse<T>;

  // If access token expired but refresh cookie exists, auto-refresh once and retry.
  if (response.status === 401) {
    const refreshed = await refreshAdminToken();
    if (refreshed) {
      const retryHeaders: HeadersInit = { ...headers, Authorization: `Bearer ${refreshed}` } as never;
      const retryRes = await fetch(url.toString(), {
        ...rest,
        headers: retryHeaders,
        credentials: 'include',
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const retryJson = (await retryRes.json()) as ApiResponse<T>;
      if (!retryRes.ok || !retryJson.success) {
        throw new ApiError(
          retryJson.error?.message ?? 'Request failed',
          retryJson.error?.code ?? 'UNKNOWN_ERROR',
          retryRes.status,
          retryJson.error?.details,
        );
      }
      return retryJson;
    }
  }

  if (!response.ok || !json.success) {
    throw new ApiError(
      json.error?.message ?? 'Request failed',
      json.error?.code ?? 'UNKNOWN_ERROR',
      response.status,
      json.error?.details,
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
