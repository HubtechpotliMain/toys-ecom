import type { AuthTokens } from '@repo/types';

const GUEST_ID_KEY = 'guest_id';

function generateGuestId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'guest_' + Math.random().toString(36).substring(2, 15);
}

function getBrowserCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'));
  return match ? decodeURIComponent(match[2]!) : null;
}

export const clientAuth = {
  getAccessToken(): string | null {
    return null; // Handled by HttpOnly cookies via proxy
  },

  getCsrfToken(): string | null {
    return getBrowserCookie('csrf_token');
  },

  getGuestId(): string | null {
    return getBrowserCookie(GUEST_ID_KEY);
  },

  /**
   * True when the server has marked this browser as holding a session (the
   * `kj_auth` hint set alongside the HttpOnly tokens). A guest has no hint, so
   * the storefront can skip `/users/me` instead of collecting a 401 per page.
   */
  hasSessionHint(): boolean {
    return getBrowserCookie('kj_auth') === '1';
  },

  /**
   * Notify any listening auth consumers that the session state may have changed.
   * Call after OTP verification, login, logout, or token refresh.
   */
  notifyAuthChange(): void {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('kj-auth-state-change'));
    }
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
};

export type { AuthTokens };
