import type { ApiResponse } from '@repo/types';
import { rewriteMediaHosts } from './media-url';

const API_URL = typeof window !== 'undefined' 
  ? '/api/proxy' 
  : (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1');

/** Ceiling for a server-side API read (ISR renders, dynamic pages). */
export const SERVER_READ_TIMEOUT_MS = 10_000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ApiClientError('API did not respond in time', 504, 'UPSTREAM_TIMEOUT')), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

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

  // Server renders share a few Vercel egress IPs; without this the API's
  // per-IP anonymous limit throttles them as one shopper (see the API's
  // AppThrottlerGuard). Server-only: the variable is not NEXT_PUBLIC, so it is
  // undefined in any browser bundle. Reads only: the login server action also
  // runs here, and its OTP sends must stay rate-limited (the API enforces this too).
  const isRead = !init.method || init.method === 'GET';
  const renderKey = typeof window === 'undefined' && isRead ? process.env.STOREFRONT_RENDER_KEY : undefined;
  if (renderKey) {
    headers.set('X-Storefront-Render-Key', renderKey);
  }

  const request = fetch(buildUrl(path, params), {
    ...init,
    headers,
    credentials: 'include',
    body: body !== undefined ? JSON.stringify(body) : undefined,
    // Use caller-supplied cache, or next.revalidate (ISR-aligned), or no-store
    // as the default for all other GET requests to avoid stale data.
    cache: init.cache ?? (next?.revalidate !== undefined ? undefined : (init.method === 'GET' ? 'no-store' : undefined)),
    ...(next ? { next } : {}),
  } as RequestInit);

  // Server-side reads get a ceiling: with none, a stalled API held a dynamic
  // page (search, filtered category) open indefinitely. A race rather than an
  // AbortSignal, because a fetch carrying a signal is excluded from Next's
  // per-render request de-duplication, which would multiply API calls.
  const response =
    typeof window === 'undefined' && isRead && !init.signal
      ? await withTimeout(request, SERVER_READ_TIMEOUT_MS)
      : await request;

  let json: ApiResponse<T>;
  try {
    // Media URLs follow NEXT_PUBLIC_MEDIA_ORIGIN (see lib/media-url.ts).
    json = JSON.parse(rewriteMediaHosts(await response.text())) as ApiResponse<T>;
  } catch {
    throw new ApiClientError('Invalid API response', response.status);
  }

  if (!response.ok || !json.success) {
    throw new ApiClientError(
      describeApiError(json.error, response.status),
      response.status,
      json.error?.code,
      json.error?.details,
    );
  }

  return json;
}

/**
 * The API's exception filter collapses every field-level failure into the bare
 * string "Validation failed" and moves the real cause into `details`. Surfacing
 * only the former left shoppers (and us) staring at an unactionable message at
 * the worst possible moment — the Pay button. Fold the details back in.
 */
function describeApiError(
  error: ApiResponse<unknown>['error'] | undefined,
  status: number,
): string {
  const base = error?.message ?? `Request failed with status ${status}`;
  const details = error?.details;
  if (!Array.isArray(details) || details.length === 0) return base;
  const parts = details
    .map((d) => {
      const field = d?.field && d.field !== 'general' ? `${d.field}: ` : '';
      return d?.message ? `${field}${d.message}` : null;
    })
    .filter((v): v is string => Boolean(v));
  return parts.length > 0 ? `${base} — ${parts.join('; ')}` : base;
}

export function getApiUrl(): string {
  return API_URL;
}
