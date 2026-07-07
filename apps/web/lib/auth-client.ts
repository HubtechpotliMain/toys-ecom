import type { AuthTokens } from '@repo/types';
import { getAccessToken, useAuthStore } from './auth-store';

const GUEST_ID_KEY = 'guest_id';

export function generateGuestId(): string {
  return `guest_${crypto.randomUUID()}`;
}

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

export const clientAuth = {
  getAccessToken(): string | null {
    return getAccessToken();
  },

  getCsrfToken(): string | null {
    return getCookie('csrf_token');
  },

  getGuestId(): string | null {
    return getCookie(GUEST_ID_KEY);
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

  setTokens(tokens: AuthTokens): void {
    useAuthStore.getState().setAccessToken(tokens.accessToken);
  },

  clearTokens(): void {
    useAuthStore.getState().clear();
  },
};

export type { AuthTokens };
