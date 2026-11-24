import { ApiError, AUTH_UNAVAILABLE, SESSION_EXPIRED } from '../api/api-error';
import { getAdminAccessToken } from '../auth-store';
import { currentAdminReturnPath } from './safe-redirect';
import { acquireAccessToken, refreshSession, type RefreshResult } from './session-refresh';

/** Show the session-expired screen. Idempotent: the session manager latches. */
export function notifySessionExpired(reason = 'unauthorized'): void {
  if (typeof window === 'undefined') return;
  void import('../session-manager').then(({ sessionManager }) => {
    sessionManager.forceExpired({ reason, returnTo: currentAdminReturnPath() });
  });
}

function sessionExpiredError(): ApiError {
  return new ApiError('Session expired — please sign in again.', SESSION_EXPIRED, 401);
}

function unavailableError(detail: string): ApiError {
  return new ApiError(
    `Could not reach the server to renew your session (${detail}). You are still signed in — check your connection and try again.`,
    AUTH_UNAVAILABLE,
    0,
  );
}

function tokenOrThrow(result: RefreshResult): string {
  if (result.status === 'ok') return result.token;
  if (result.status === 'rejected') {
    notifySessionExpired('refresh_rejected');
    throw sessionExpiredError();
  }
  throw unavailableError(result.detail);
}

export interface AuthorizedOptions {
  /**
   * Sign-in, password-reset and invitation calls: sent as-is, with whatever
   * token happens to be in memory, and never refreshed or retried. A 401 there
   * is "wrong password", not "session expired".
   */
  isPublic?: boolean;
  /** Renew first unless the token is good for at least this long. */
  minValidityMs?: number;
}

/**
 * Send an authenticated admin request. EVERY request type uses this — JSON,
 * multipart uploads, binary downloads — so they all behave identically:
 *
 *   1. Make sure the access token is fresh, renewing it first if it is missing
 *      or about to lapse.
 *   2. Send.
 *   3. On a 401, renew once and send once more.
 *   4. A second 401, or a refresh the server rejects, ends the session.
 *
 * `send` is called at most twice, so a failed refresh can never loop.
 */
export async function runAuthorized<R>(
  send: (token: string | null) => Promise<R>,
  statusOf: (result: R) => number,
  options: AuthorizedOptions = {},
): Promise<R> {
  if (options.isPublic) return send(getAdminAccessToken());

  const token = tokenOrThrow(await acquireAccessToken(options.minValidityMs));
  const first = await send(token);
  if (statusOf(first) !== 401) return first;

  // The token looked fresh but the server refused it: the role or password
  // changed, or the token belongs to a session cookie that has since moved on.
  // If another tab has already renewed, `refreshSession` returns its token.
  const renewed = tokenOrThrow(await refreshSession());
  const second = await send(renewed);
  if (statusOf(second) === 401) {
    notifySessionExpired('unauthorized_after_refresh');
    throw sessionExpiredError();
  }
  return second;
}
