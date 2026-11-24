import { useAdminAuthStore } from '../auth-store';

/**
 * Matches the API's default idle window for an admin session (30 days).
 *
 * This cookie is only a UX hint that lets middleware avoid a pointless
 * round-trip; it is never authentication. The real session lives in the
 * HttpOnly `admin_refresh_token` cookie and is re-validated server-side on
 * every request, so a forged or stale presence cookie grants exactly nothing.
 * It is re-written on every token refresh, so it slides with the session.
 */
export const ADMIN_PRESENCE_MAX_AGE_SEC = 30 * 24 * 3600;
export const ADMIN_PRESENCE_COOKIE = 'admin_presence';
const LEGACY_SESSION_COOKIE = 'admin_session';
/** Access tokens were once persisted here. They are now memory-only. */
const LEGACY_TOKEN_STORAGE_KEY = 'admin_access_token';

function clearLegacySessionCookie(): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${LEGACY_SESSION_COOKIE}=; path=/; max-age=0`;
}

/** Remove an access token left in localStorage by an earlier build. */
export function purgeLegacyStoredToken(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
  } catch {
    // Storage can be unavailable (private mode, blocked); nothing to purge.
  }
}

/**
 * Hold the access token in memory only.
 *
 * It is never written to localStorage or sessionStorage: anything there is
 * readable by any script on the page and survives the tab, while a 15-minute
 * token in memory is gone the moment the tab closes. A reload or a new tab
 * gets its token from the HttpOnly session cookie via a refresh.
 */
export function setAuthToken(token: string): void {
  useAdminAuthStore.getState().setAccessToken(token);
  purgeLegacyStoredToken();
  if (typeof document !== 'undefined') {
    clearLegacySessionCookie();
    document.cookie = `${ADMIN_PRESENCE_COOKIE}=1; path=/; max-age=${ADMIN_PRESENCE_MAX_AGE_SEC}; SameSite=Lax`;
  }
}

export function clearAuthToken(): void {
  useAdminAuthStore.getState().clear();
  purgeLegacyStoredToken();
  if (typeof document !== 'undefined') {
    document.cookie = `${ADMIN_PRESENCE_COOKIE}=; path=/; max-age=0`;
    clearLegacySessionCookie();
  }
}

/**
 * Headers every mutating admin request needs to pass the server's CSRF guard:
 * an `X-CSRF-Token` matching the readable `csrf_token` cookie.
 */
export function mutatingRequestHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
  if (typeof document !== 'undefined') {
    const csrf = document.cookie.match(/(?:^|; )csrf_token=([^;]*)/)?.[1];
    if (csrf) headers['X-CSRF-Token'] = decodeURIComponent(csrf);
  }
  return headers;
}
