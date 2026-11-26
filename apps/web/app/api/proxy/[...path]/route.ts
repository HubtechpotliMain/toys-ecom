import { NextRequest, NextResponse } from 'next/server';
import { getAccessToken, getGuestId, getRefreshToken } from '@/lib/auth-server';
import { getApiUrl } from '@/lib/api-client';
import { applyShopperIdentity } from '@/lib/proxy-shopper-identity';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1';

// Access tokens are short-lived (15m). Without this, any authenticated call made after
// expiry surfaces as a bare 401 on /account, /account/orders, etc. — the frontend has
// no way to distinguish "not signed in" from "session needs a silent refresh", so it
// falls back to a generic "couldn't load" error. Paths under /auth are excluded to
// avoid refresh-looping on the login/refresh/otp endpoints themselves.
const REFRESH_EXCLUDED_PREFIXES = ['/auth/'];

type RefreshedTokens = { accessToken: string; refreshToken: string; expiresIn: number; refreshTtlMs: number };

/**
 * Single-flight refresh.
 *
 * A page load fires many API calls at once. Once the 15-minute access cookie
 * expires they all 401 together, and every one of them used to POST
 * /auth/refresh with the same cookie. Rotation makes the first one win and the
 * rest arrive holding a token that was just consumed — which the API read as
 * token theft and answered by revoking every session on every device. That is
 * the root cause of the "logged out on refresh / after about an hour" reports.
 *
 * Keyed by the refresh token itself, so two different signed-in users served by
 * the same warm lambda never share an entry. The entry is deleted as soon as it
 * settles, so a later genuine refresh is never served a stale result.
 *
 * This dedupes within one server instance. It is deliberately paired with the
 * bounded replay window on the API (REFRESH_ROTATION_GRACE_MS) which covers the
 * cross-instance case — neither is sufficient on its own.
 */
const inFlightRefreshes = new Map<string, Promise<RefreshedTokens | null>>();

function refreshOnce(refreshToken: string): Promise<RefreshedTokens | null> {
  const existing = inFlightRefreshes.get(refreshToken);
  if (existing) return existing;

  const pending = tryRefreshTokens(refreshToken).finally(() => {
    inFlightRefreshes.delete(refreshToken);
  });
  inFlightRefreshes.set(refreshToken, pending);
  return pending;
}

async function tryRefreshTokens(refreshToken: string): Promise<RefreshedTokens | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
      // A hung refresh would block every request waiting on the single-flight
      // promise below, not just this one.
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { success?: boolean; data?: Partial<RefreshedTokens> };
    if (!json.success || !json.data?.accessToken || !json.data?.refreshToken) return null;
    return {
      accessToken: json.data.accessToken,
      refreshToken: json.data.refreshToken,
      expiresIn: json.data.expiresIn ?? 900,
      // Falls back to 7 days only if the API response is missing it (older
      // API build) — the API now preserves the original "remember me" TTL
      // across rotation (see auth.service.ts `refresh()`).
      refreshTtlMs: json.data.refreshTtlMs ?? 60 * 60 * 24 * 7 * 1000,
    };
  } catch {
    return null;
  }
}

// Node's fetch (undici) throws a bare `TypeError: fetch failed` for any
// connection-level failure (DNS, refused connection, TLS, timeout) — the
// actual reason lives in `.cause`, not `.message`. Without unwrapping it,
// every network hiccup between this proxy and the API surfaces to the user
// as the literal string "fetch failed" (exactly what was reported), with
// nothing logged server-side to diagnose it. Retry once: the request never
// reached the API (fetch itself threw, not an HTTP error response), so a
// retry can't double-apply anything — safe for POST/PATCH/DELETE too.
/**
 * Upstream requests must not hang.
 *
 * Without a timeout a stalled API pins this serverless function for the whole
 * platform limit, and the retry below doubles that. 8s is well above normal
 * API latency and well below any function timeout.
 */
const UPSTREAM_TIMEOUT_MS = 8_000;

/**
 * Payment and checkout routes call Cashfree synchronously (the API allows
 * that call 15s), and order creation reserves stock inside a transaction.
 * With the generic 8s budget the proxy gave up while the API was still
 * working: the shopper saw "couldn't reach the server" at the Pay button
 * while a payment session (or the order itself) was created behind their
 * back. Give those routes room to finish; `maxDuration` below makes sure the
 * platform does not cut the function off first.
 */
const PAYMENT_TIMEOUT_MS = 25_000;
const PAYMENT_PATH_PREFIXES = ['/payments/', '/checkout/'];

function upstreamTimeoutFor(path: string) {
  return PAYMENT_PATH_PREFIXES.some((p) => path.startsWith(p)) ? PAYMENT_TIMEOUT_MS : UPSTREAM_TIMEOUT_MS;
}

export const maxDuration = 30;

/** Retrying these is safe: a repeat cannot create or change anything. */
const IDEMPOTENT_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

async function fetchWithRetry(
  url: string,
  options: RequestInit,
  timeoutMs: number,
  attempts = 2,
): Promise<Response> {
  let lastErr: unknown;
  // The previous version retried every method. The justification was that
  // fetch threw before reaching the API — but undici also throws on a socket
  // error that happens *after* the request was written and processed, so a
  // retried POST could place a second order or capture a second payment.
  // Checkout carries an idempotency key; most other writes do not, and a blanket
  // retry is not something to reason about per-route.
  const method = (options.method ?? 'GET').toUpperCase();
  const maxAttempts = IDEMPOTENT_METHODS.has(method) ? attempts : 1;

  for (let i = 0; i < maxAttempts; i++) {
    try {
      return await fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
      lastErr = err;
      if (i < maxAttempts - 1) await new Promise((r) => setTimeout(r, 300));
    }
  }
  const cause = (lastErr as { cause?: unknown })?.cause;
  console.error(
    `[api/proxy] upstream fetch failed for ${method} ${url}`,
    lastErr instanceof Error ? lastErr.message : String(lastErr),
    cause ? `cause: ${String(cause)}` : '',
  );
  throw lastErr;
}

async function forward(req: NextRequest, url: string, accessToken: string | null, guestId: string | null) {
  const headers = new Headers(req.headers);
  headers.delete('host');
  headers.delete('cookie');
  headers.delete('connection');

  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }
  if (guestId && !headers.has('X-Guest-Id')) {
    headers.set('X-Guest-Id', guestId);
  }
  applyShopperIdentity(headers, req.headers);

  const options: RequestInit = {
    method: req.method,
    headers,
    redirect: 'manual',
  };

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const body = await req.arrayBuffer();
    if (body.byteLength > 0) {
      options.body = body;
    }
  }

  const apiPath = req.nextUrl.pathname.replace('/api/proxy', '');
  return fetchWithRetry(url, options, upstreamTimeoutFor(apiPath));
}

async function handleProxy(req: NextRequest) {
  try {
    const path = req.nextUrl.pathname.replace('/api/proxy', '');
    const search = req.nextUrl.search;
    const url = `${API_BASE_URL}${path}${search}`;

    const [accessToken, guestId] = await Promise.all([getAccessToken(), getGuestId()]);
    let response = await forward(req, url, accessToken, guestId);
    let refreshed: RefreshedTokens | null = null;

    // Deliberately does NOT require `accessToken` to be truthy here. The access-token
    // cookie has a 15-minute maxAge (see setAuthTokens in lib/auth-server.ts) and the
    // browser auto-deletes it once expired — so on any session older than 15 minutes,
    // accessToken is already null by the time this runs, which is the single most common
    // real-world case, not an edge case. Gating on it meant refresh only ever fired for a
    // present-but-rejected token (tampered/revoked), never for the ordinary "access token
    // quietly expired" case — silently stranding a signed-in user on 401s despite still
    // holding a valid 7-day refresh token. The actual gate is just "did we get a 401, and
    // is there a refresh token worth trying" — both already handled below.
    const eligibleForRefresh =
      response.status === 401 &&
      !REFRESH_EXCLUDED_PREFIXES.some((prefix) => path.startsWith(prefix));

    if (eligibleForRefresh) {
      const refreshToken = await getRefreshToken();
      if (refreshToken) {
        refreshed = await refreshOnce(refreshToken);
        if (refreshed) {
          response = await forward(req, url, refreshed.accessToken, guestId);
        }
      }
    }

    const resHeaders = new Headers(response.headers);
    resHeaders.delete('content-encoding');
    resHeaders.delete('transfer-encoding');
    resHeaders.delete('set-cookie');

    const nextResponse = new NextResponse(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: resHeaders,
    });

    if (refreshed) {
      nextResponse.cookies.set('access_token', refreshed.accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: refreshed.expiresIn,
      });
      nextResponse.cookies.set('refresh_token', refreshed.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        // Honor the API's actual TTL (30 days for a "remember me" session,
        // now preserved across rotation server-side — see auth.service.ts
        // `refresh()`) instead of hardcoding 7 days, which previously reset
        // every remembered session's cookie lifetime down to 7 days on its
        // very first silent refresh.
        maxAge: Math.round(refreshed.refreshTtlMs / 1000),
      });
    } else if (eligibleForRefresh) {
      // Refresh was attempted and failed (or no refresh token was present) — the session
      // is genuinely dead. Clear stale cookies so the client can cleanly re-prompt sign-in
      // instead of repeatedly retrying a doomed request.
      nextResponse.cookies.delete('access_token');
      nextResponse.cookies.delete('refresh_token');
    }

    return nextResponse;
  } catch (err: unknown) {
    // Network-level failures reach here with a raw, unhelpful message like
    // "fetch failed" (see fetchWithRetry above, which already logged the
    // real cause) — never surface that literal string to the user.
    const isNetworkFailure = err instanceof TypeError || (err as { cause?: unknown })?.cause !== undefined;
    return NextResponse.json(
      {
        success: false,
        error: {
          message: isNetworkFailure
            ? "We couldn't reach the server. Please check your connection and try again."
            : err instanceof Error
              ? err.message
              : 'Proxy Error',
        },
      },
      { status: 500 },
    );
  }
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const PATCH = handleProxy;
export const DELETE = handleProxy;
