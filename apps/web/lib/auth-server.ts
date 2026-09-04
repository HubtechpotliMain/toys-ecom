import { cookies } from 'next/headers';
import type { AuthTokens } from '@repo/types';

const ACCESS_TOKEN_KEY = 'access_token';
const REFRESH_TOKEN_KEY = 'refresh_token';
const GUEST_ID_KEY = 'guest_id';
/** JS-readable "a session exists" hint; see middleware.ts for the rationale. */
const AUTH_HINT_KEY = 'kj_auth';

const COOKIE_OPTIONS = {
  httpOnly: false,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
};

export async function getAccessToken(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(ACCESS_TOKEN_KEY)?.value ?? null;
}

export async function getRefreshToken(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(REFRESH_TOKEN_KEY)?.value ?? null;
}

export async function getGuestId(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(GUEST_ID_KEY)?.value ?? null;
}

/**
 * `refreshTtlMs` should be the `refreshTtlMs` the API returned alongside the
 * tokens (auth.service.ts issues 30 days for the customer OTP/magic-link
 * flows via `rememberMe`, 7 days otherwise). Without it, this used to
 * hardcode 7 days regardless of what the API actually granted — so the
 * browser silently deleted a still-valid 30-day refresh token's cookie after
 * only 7 days, logging the user out well before their session should have
 * expired. Falls back to 7 days only if the caller doesn't have the API's
 * value (e.g. an older API response shape).
 */
export async function setAuthTokens(tokens: AuthTokens, refreshTtlMs?: number): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(ACCESS_TOKEN_KEY, tokens.accessToken, {
    ...COOKIE_OPTIONS,
    httpOnly: true,
    maxAge: tokens.expiresIn,
  });
  cookieStore.set(REFRESH_TOKEN_KEY, tokens.refreshToken, {
    ...COOKIE_OPTIONS,
    httpOnly: true,
    maxAge: Math.round((refreshTtlMs ?? 60 * 60 * 24 * 7 * 1000) / 1000),
  });
  cookieStore.set(AUTH_HINT_KEY, '1', {
    ...COOKIE_OPTIONS,
    maxAge: Math.round((refreshTtlMs ?? 60 * 60 * 24 * 7 * 1000) / 1000),
  });
}

export async function clearAuthTokens(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(ACCESS_TOKEN_KEY);
  cookieStore.delete(REFRESH_TOKEN_KEY);
  cookieStore.delete(AUTH_HINT_KEY);
}

/**
 * Reads the guest_id cookie assigned by middleware.ts. Normally always present —
 * middleware sets it on every request before any Server Component runs. The
 * generate-and-set fallback below only matters for edge cases middleware's
 * matcher doesn't cover, and is wrapped in try/catch because `cookies().set()`
 * throws when called outside a Server Action/Route Handler: a page/generateMetadata
 * render must never crash just because this fallback couldn't persist a cookie
 * (that exact failure mode previously rendered every product page as a false
 * "not found" for any request without an existing guest_id — see middleware.ts).
 */
export async function ensureGuestId(): Promise<string> {
  const cookieStore = await cookies();
  const existing = cookieStore.get(GUEST_ID_KEY)?.value;
  if (existing) return existing;

  const guestId = `guest_${crypto.randomUUID()}`;
  try {
    cookieStore.set(GUEST_ID_KEY, guestId, {
      ...COOKIE_OPTIONS,
      maxAge: 60 * 60 * 24 * 365,
    });
  } catch {
    // Not writable in this context (e.g. plain Server Component render) —
    // middleware should have already set it; this is a last-resort value.
  }
  return guestId;
}

export async function isAuthenticated(): Promise<boolean> {
  return !!(await getAccessToken());
}
