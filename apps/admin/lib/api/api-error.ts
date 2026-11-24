export class ApiError extends Error {
  constructor(
    message: string,
    public code: string,
    public status: number,
    public details?: { field: string; message: string }[],
    public meta?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * The server definitively ended the session: the refresh endpoint itself
 * answered 401 (revoked, expired, or never existed). Only the central client
 * raises this, and it is the ONLY error that may send an admin to sign in.
 */
export const SESSION_EXPIRED = 'SESSION_EXPIRED';

/**
 * The session could not be renewed because the server could not be reached.
 * The session itself is untouched, so the admin stays signed in and the action
 * can simply be retried.
 */
export const AUTH_UNAVAILABLE = 'AUTH_UNAVAILABLE';

export function isSessionExpired(error: unknown): boolean {
  return error instanceof ApiError && error.code === SESSION_EXPIRED;
}

/** A request that failed for an authentication reason and must not be auto-retried. */
export function isAuthFailure(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  return error.status === 401 || error.code === SESSION_EXPIRED;
}

/**
 * A sensitive operation was refused because the caller has not re-authenticated
 * recently. Distinct from an ordinary 403: the UI should open the step-up
 * dialog and let the user retry, not tell them they lack permission.
 */
export function isStepUpRequired(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.status !== 403) return false;
  return error.code === 'STEP_UP_REQUIRED' || /confirm your password/i.test(error.message);
}

/**
 * The caller is authenticated but their role does not carry the permission.
 *
 * Deliberately distinct from `isAuthFailure`: a 403 must never bounce the user
 * to the login screen. They are signed in correctly; sending them back to a
 * login form they will pass and then fail again is the 403 loop this guards
 * against. Step-up 403s are excluded — those are re-authentication prompts, not
 * authorization failures.
 */
export function isPermissionDenied(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.status !== 403) return false;
  return !isStepUpRequired(error);
}
