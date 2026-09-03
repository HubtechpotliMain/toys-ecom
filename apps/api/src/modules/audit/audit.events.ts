/**
 * Canonical audit action names.
 *
 * These are stable identifiers written into `audit_logs.action` and queried
 * from the admin UI — treat them as an API, not as free text. Never inline a
 * string literal at a call site.
 */
export const AUDIT_ACTIONS = {
  // ─── Authentication ───────────────────────────────────────────────────────
  ADMIN_LOGIN_SUCCESS: 'ADMIN_LOGIN_SUCCESS',
  ADMIN_LOGIN_FAILED: 'ADMIN_LOGIN_FAILED',
  ADMIN_LOGOUT: 'ADMIN_LOGOUT',
  ADMIN_LOCKED_OUT: 'ADMIN_LOCKED_OUT',
  ADMIN_STEP_UP_SUCCESS: 'ADMIN_STEP_UP_SUCCESS',
  ADMIN_STEP_UP_FAILED: 'ADMIN_STEP_UP_FAILED',

  // ─── Sessions ─────────────────────────────────────────────────────────────
  ADMIN_SESSION_CREATED: 'ADMIN_SESSION_CREATED',
  ADMIN_SESSION_REVOKED: 'ADMIN_SESSION_REVOKED',
  ADMIN_ALL_SESSIONS_REVOKED: 'ADMIN_ALL_SESSIONS_REVOKED',
  ADMIN_SESSION_REPLAY_DETECTED: 'ADMIN_SESSION_REPLAY_DETECTED',

  // ─── Invitations ──────────────────────────────────────────────────────────
  ADMIN_INVITED: 'ADMIN_INVITED',
  ADMIN_INVITATION_RESENT: 'ADMIN_INVITATION_RESENT',
  ADMIN_INVITATION_CANCELLED: 'ADMIN_INVITATION_CANCELLED',
  ADMIN_INVITATION_ACCEPTED: 'ADMIN_INVITATION_ACCEPTED',

  // ─── Passwords ────────────────────────────────────────────────────────────
  ADMIN_PASSWORD_CHANGED: 'ADMIN_PASSWORD_CHANGED',
  ADMIN_PASSWORD_RESET_REQUESTED: 'ADMIN_PASSWORD_RESET_REQUESTED',
  ADMIN_PASSWORD_RESET_COMPLETED: 'ADMIN_PASSWORD_RESET_COMPLETED',
  ADMIN_PASSWORD_RESET_FORCED: 'ADMIN_PASSWORD_RESET_FORCED',

  // ─── Two-factor ───────────────────────────────────────────────────────────
  ADMIN_2FA_SETUP_STARTED: 'ADMIN_2FA_SETUP_STARTED',
  ADMIN_2FA_ENABLED: 'ADMIN_2FA_ENABLED',
  ADMIN_2FA_RESET: 'ADMIN_2FA_RESET',
  ADMIN_2FA_VERIFICATION_FAILED: 'ADMIN_2FA_VERIFICATION_FAILED',
  ADMIN_RECOVERY_CODE_USED: 'ADMIN_RECOVERY_CODE_USED',
  ADMIN_RECOVERY_CODES_REGENERATED: 'ADMIN_RECOVERY_CODES_REGENERATED',

  // ─── Account lifecycle / RBAC ─────────────────────────────────────────────
  ADMIN_CREATED: 'ADMIN_CREATED',
  ADMIN_UPDATED: 'ADMIN_UPDATED',
  ADMIN_ROLE_CHANGED: 'ADMIN_ROLE_CHANGED',
  ADMIN_DISABLED: 'ADMIN_DISABLED',
  ADMIN_ENABLED: 'ADMIN_ENABLED',
  ADMIN_SUSPENDED: 'ADMIN_SUSPENDED',
  ROLE_CREATED: 'ROLE_CREATED',
  ROLE_UPDATED: 'ROLE_UPDATED',
  ROLE_DELETED: 'ROLE_DELETED',
  ROLE_PERMISSION_GRANTED: 'ROLE_PERMISSION_GRANTED',
  ROLE_PERMISSION_REVOKED: 'ROLE_PERMISSION_REVOKED',
  PERMISSION_CREATED: 'PERMISSION_CREATED',
  PERMISSION_DELETED: 'PERMISSION_DELETED',

  // ─── Authorization ────────────────────────────────────────────────────────
  AUTHZ_DENIED: 'AUTHZ_DENIED',
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];

export const AUDIT_OUTCOME = {
  SUCCESS: 'success',
  DENIED: 'denied',
  ERROR: 'error',
} as const;

export type AuditOutcome = (typeof AUDIT_OUTCOME)[keyof typeof AUDIT_OUTCOME];

export const AUDIT_MODULES = {
  AUTH: 'auth',
  RBAC: 'rbac',
  ADMINS: 'admins',
  SECURITY: 'security',
} as const;
