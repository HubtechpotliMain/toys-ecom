import { cookies } from 'next/headers';
import type { AuthTokens } from '@repo/types';

const ACCESS_TOKEN_KEY = 'access_token';
const REFRESH_TOKEN_KEY = 'refresh_token';
const GUEST_ID_KEY = 'guest_id';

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

export async function setAuthTokens(tokens: AuthTokens): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(ACCESS_TOKEN_KEY, tokens.accessToken, {
    ...COOKIE_OPTIONS,
    maxAge: tokens.expiresIn,
  });
  cookieStore.set(REFRESH_TOKEN_KEY, tokens.refreshToken, {
    ...COOKIE_OPTIONS,
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearAuthTokens(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(ACCESS_TOKEN_KEY);
  cookieStore.delete(REFRESH_TOKEN_KEY);
}

export async function ensureGuestId(): Promise<string> {
  const cookieStore = await cookies();
  const existing = cookieStore.get(GUEST_ID_KEY)?.value;
  if (existing) return existing;

  const guestId = `guest_${crypto.randomUUID()}`;
  cookieStore.set(GUEST_ID_KEY, guestId, {
    ...COOKIE_OPTIONS,
    maxAge: 60 * 60 * 24 * 365,
  });
  return guestId;
}

export async function isAuthenticated(): Promise<boolean> {
  return !!(await getAccessToken());
}
