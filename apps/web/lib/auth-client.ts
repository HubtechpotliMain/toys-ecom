import type { AuthTokens } from '@repo/types';

const ACCESS_TOKEN_KEY = 'access_token';
const REFRESH_TOKEN_KEY = 'refresh_token';
const GUEST_ID_KEY = 'guest_id';

export function generateGuestId(): string {
  return `guest_${crypto.randomUUID()}`;
}

export const clientAuth = {
  getAccessToken(): string | null {
    if (typeof document === 'undefined') return null;
    const match = document.cookie.match(new RegExp(`(?:^|; )${ACCESS_TOKEN_KEY}=([^;]*)`));
    return match?.[1] ? decodeURIComponent(match[1]) : null;
  },

  getGuestId(): string | null {
    if (typeof document === 'undefined') return null;
    const match = document.cookie.match(new RegExp(`(?:^|; )${GUEST_ID_KEY}=([^;]*)`));
    return match?.[1] ? decodeURIComponent(match[1]) : null;
  },

  setAccessToken(token: string, expiresIn: number): void {
    if (typeof document === 'undefined') return;
    document.cookie = `${ACCESS_TOKEN_KEY}=${encodeURIComponent(token)}; path=/; max-age=${expiresIn}; samesite=lax${process.env.NODE_ENV === 'production' ? '; secure' : ''}`;
  },

  setGuestId(guestId: string): void {
    if (typeof document === 'undefined') return;
    document.cookie = `${GUEST_ID_KEY}=${encodeURIComponent(guestId)}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  },

  ensureGuestId(): string {
    const existing = clientAuth.getGuestId();
    if (existing) return existing;
    const guestId = generateGuestId();
    clientAuth.setGuestId(guestId);
    return guestId;
  },

  clearTokens(): void {
    if (typeof document === 'undefined') return;
    document.cookie = `${ACCESS_TOKEN_KEY}=; path=/; max-age=0`;
    document.cookie = `${REFRESH_TOKEN_KEY}=; path=/; max-age=0`;
  },

  setTokens(tokens: AuthTokens): void {
    clientAuth.setAccessToken(tokens.accessToken, tokens.expiresIn);
  },
};

export type { AuthTokens };
