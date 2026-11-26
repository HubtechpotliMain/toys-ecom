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

  /** From the response's Retry-After header, when the API sent one. */
  retryAfterMs?: number;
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

  const url = buildUrl(path, params);
  const send = (attemptHeaders: Headers, timeoutMs: number | null): Promise<ApiResponse<T>> => {
    const request = fetch(url, {
      ...init,
      headers: attemptHeaders,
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
    return readResponse<T>(timeoutMs === null ? request : withTimeout(request, timeoutMs));
  };

  // Only a server-side read is retried: it is idempotent, and it is what a
  // product page's render hangs on. Browser calls keep their single attempt
  // (their callers already show their own retry UI), and writes are never
  // repeated here — an order or an OTP send must not be sent twice.
  if (typeof window !== 'undefined' || !isRead || init.signal) {
    return send(headers, null);
  }
  return serverReadWithRetry((attempt, timeoutMs) => {
    if (attempt === 0) return send(headers, timeoutMs);
    // A differing header gives the retry its own request: React and Next
    // de-duplicate identical fetches within a render, which would otherwise
    // hand the retry the very response that just failed.
    const retryHeaders = new Headers(headers);
    retryHeaders.set('X-Retry-Attempt', String(attempt));
    return send(retryHeaders, timeoutMs);
  });
}

/** Total time a server-side read may spend across all its attempts. */
export const SERVER_READ_BUDGET_MS = 15_000;
const SERVER_READ_MAX_ATTEMPTS = 3;
/** A retry is only worth starting if it has at least this long to finish. */
const MIN_ATTEMPT_MS = 2_500;
const RETRYABLE_STATUS = new Set([429, 502, 503, 504]);

/**
 * True for failures that are about the moment, not the request: the API's
 * rate limit (429), a gateway or upstream hiccup (502/503/504, our own
 * timeout), or a network error that never produced a response. A 404 or a
 * 400 is a real answer and is never retried.
 */
export function isTransientApiError(err: unknown): boolean {
  if (err instanceof ApiClientError) return RETRYABLE_STATUS.has(err.status);
  // fetch() rejects with a TypeError when the connection fails outright.
  return err instanceof TypeError;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Runs a server-side read up to three times inside one time budget. On the
 * 26 Nov 2026 storefront, every server render and every proxied browser call
 * reached the API from a few Cloudflare egress addresses that shared one
 * 300/min anonymous bucket; one 429 on a product whose page was not yet
 * cached sent the shopper to "Something went wrong". Backoff is short and
 * jittered (so a burst of renders does not retry in lockstep), honours a
 * short Retry-After, and gives up early rather than overrun the budget.
 */
export async function serverReadWithRetry<T>(
  attempt: (n: number, timeoutMs: number) => Promise<T>,
  budgetMs = SERVER_READ_BUDGET_MS,
): Promise<T> {
  const started = Date.now();
  let lastError: unknown;
  for (let n = 0; n < SERVER_READ_MAX_ATTEMPTS; n++) {
    const remaining = budgetMs - (Date.now() - started);
    try {
      return await attempt(n, Math.min(SERVER_READ_TIMEOUT_MS, remaining));
    } catch (err) {
      lastError = err;
      if (!isTransientApiError(err) || n === SERVER_READ_MAX_ATTEMPTS - 1) throw err;
      const retryAfter = err instanceof ApiClientError ? err.retryAfterMs : undefined;
      const backoff = 250 * 3 ** n + Math.floor(Math.random() * 150);
      const delay = retryAfter !== undefined && retryAfter <= 2_000 ? Math.max(retryAfter, backoff) : backoff;
      const left = budgetMs - (Date.now() - started) - delay;
      if (left < MIN_ATTEMPT_MS) throw err;
      await sleep(delay);
    }
  }
  throw lastError;
}

async function readResponse<T>(pending: Promise<Response>): Promise<ApiResponse<T>> {
  const response = await pending;

  let json: ApiResponse<T>;
  try {
    // Media URLs follow NEXT_PUBLIC_MEDIA_ORIGIN (see lib/media-url.ts).
    json = JSON.parse(rewriteMediaHosts(await response.text())) as ApiResponse<T>;
  } catch {
    throw new ApiClientError('Invalid API response', response.status);
  }

  if (!response.ok || !json.success) {
    const error = new ApiClientError(
      describeApiError(json.error, response.status),
      response.status,
      json.error?.code,
      json.error?.details,
    );
    const retryAfterHeader = response.headers.get('retry-after');
    const retryAfter = retryAfterHeader === null || retryAfterHeader.trim() === '' ? NaN : Number(retryAfterHeader);
    if (Number.isFinite(retryAfter) && retryAfter >= 0) error.retryAfterMs = retryAfter * 1000;
    throw error;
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
