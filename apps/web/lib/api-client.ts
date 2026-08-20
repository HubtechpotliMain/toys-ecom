import type { ApiResponse } from '@repo/types';

const API_URL = typeof window !== 'undefined' 
  ? '/api/proxy' 
  : (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1');

export class ApiClientError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public details?: Array<{ field: string; message: string }>,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export interface FetchOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined | null>;
  token?: string | null;
  guestId?: string | null;
  brandId?: string | null;
  /** Next.js extended fetch options — revalidate/tags for data cache control */
  next?: { revalidate?: number | false; tags?: string[] };
}

function buildUrl(path: string, params?: FetchOptions['params']): string {
  const base = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const urlString = path.startsWith('http') ? path : `${API_URL}${path}`;
  const url = new URL(urlString, base);
  
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }
  
  return path.startsWith('http') || API_URL.startsWith('http') 
    ? url.toString() 
    : url.pathname + url.search;
}

export async function apiFetch<T>(
  path: string,
  options: FetchOptions = {},
): Promise<ApiResponse<T>> {
  const { body, params, token, guestId, brandId, next, headers: customHeaders, ...init } = options;

  const headers = new Headers(customHeaders);
  headers.set('Accept', 'application/json');

  if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  if (typeof document !== 'undefined' && init.method && init.method !== 'GET') {
    const csrf = document.cookie.match(/(?:^|; )csrf_token=([^;]*)/)?.[1];
    if (csrf) {
      headers.set('X-CSRF-Token', decodeURIComponent(csrf));
      headers.set('X-Requested-With', 'XMLHttpRequest');
    }
  }

  if (guestId) {
    headers.set('X-Guest-Id', guestId);
  }

  if (brandId) {
    headers.set('X-Brand-Id', brandId);
  }

  const response = await fetch(buildUrl(path, params), {
    ...init,
    headers,
    credentials: 'include',
    body: body !== undefined ? JSON.stringify(body) : undefined,
    // Use caller-supplied cache, or next.revalidate (ISR-aligned), or no-store
    // as the default for all other GET requests to avoid stale data.
    cache: init.cache ?? (next?.revalidate !== undefined ? undefined : (init.method === 'GET' ? 'no-store' : undefined)),
    ...(next ? { next } : {}),
  } as RequestInit);

  let json: ApiResponse<T>;
  try {
    json = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new ApiClientError('Invalid API response', response.status);
  }

  if (!response.ok || !json.success) {
    throw new ApiClientError(
      json.error?.message ?? `Request failed with status ${response.status}`,
      response.status,
      json.error?.code,
      json.error?.details,
    );
  }

  return json;
}

export function getApiUrl(): string {
  return API_URL;
}
