# Admin Auth Module

## Purpose

Administrator identity, entirely separate from customer accounts: password +
mandatory TOTP second factor, long-lived revocable per-device sessions,
invitation-based onboarding, password/2FA recovery, and step-up
re-authentication for sensitive operations.

## Authentication flow

```
POST /auth/login            email + password  →  MFA challenge token (5 min)
                            NO access token, NO session, NO cookie

  ├─ enrolled  → POST /auth/mfa/verify        TOTP code   → session + access token
  │            → POST /auth/mfa/recovery      backup code → session + access token
  │
  └─ not enrolled
       POST /auth/mfa/setup/start             → secret + QR
       POST /auth/mfa/setup/verify   TOTP code → session + recovery codes (shown once)
```

There is no code path that issues an admin session without a verified second
factor. `two_factor_status = required` is treated as "must enrol first", so
existing accounts are migrated by being routed into enrolment at their next
sign-in rather than by being locked out.

## Session architecture

| Layer | Lifetime | Where |
|---|---|---|
| Access token (JWT) | **15 minutes** | `Authorization: Bearer` |
| Device session | **90 days absolute, 30 days idle** (configurable) | `admin_sessions` row |
| Session credential | rotates on every refresh | `admin_refresh_token` HttpOnly cookie |

* One row per browser/device. Signing in on a laptop never authenticates a
  phone; revoking one device leaves the others alone.
* `expires_at` is fixed at creation and **never** extended by a rotation, so
  the absolute lifetime is a real ceiling rather than a sliding window. The
  idle window does slide: each refresh moves `last_activity_at` forward.
  Both are set by `ADMIN_SESSION_ABSOLUTE_DAYS` / `ADMIN_SESSION_IDLE_DAYS`
  (see `admin-session.policy.ts`).
* `AdminAuthGuard` re-reads the session row on every request, so revocation is
  immediate and server-enforced — deleting a cookie is not a sign-out.
* Rotation is confirmed. A refresh parks the successor in `next_token_hash`
  and leaves the current token valid; the successor is promoted, and the old
  hash demoted to `prev_token_hash`, the first time the browser presents it.
  A refresh response that never arrives therefore cannot sign anyone out.
* Once promoted, the retired token is tolerated for
  `ADMIN_SESSION_ROTATION_GRACE_SECONDS` (60s, requests already in flight).
  Presenting it later revokes that one session as token reuse.

## Long session ≠ long privilege

`admin_users.security_version` is embedded in every access token as `sv` and
bumped on role change, disable, password reset and 2FA reset. The guard rejects
any token whose `sv` is stale, and `PermissionsGuard` resolves the caller's role
and permissions from the database (Redis-cached, invalidated on change) rather
than from the token's `role` claim.

## Public interfaces

| Route | Notes |
|---|---|
| `POST /v1/admin/auth/bootstrap` | First Super Admin only. Refuses once any admin exists; also requires `ADMIN_BOOTSTRAP_TOKEN`. |
| `POST /v1/admin/auth/login` | Password step. Returns a challenge, never a session. |
| `POST /v1/admin/auth/mfa/verify` \| `/mfa/recovery` | Completes sign-in. |
| `POST /v1/admin/auth/mfa/setup/start` \| `/setup/verify` | Mandatory enrolment. |
| `POST /v1/admin/auth/refresh` | Rotates the session credential, mints a new access token. |
| `POST /v1/admin/auth/logout` \| `/logout-cookie` | Current device only. |
| `GET /v1/admin/auth/sessions`, `DELETE /sessions/:id`, `POST /sessions/revoke-others` | Device management. |
| `POST /v1/admin/auth/change-password`, `/forgot-password`, `/reset-password` | Password lifecycle. |
| `GET /v1/admin/auth/invitation`, `POST /invitation/accept` | Onboarding. |
| `POST /v1/admin/auth/step-up`, `GET /step-up/status` | Re-authentication. |
| `/v1/admin/admins/*` | Super Admin management — see `AdminManagementController`. |

There is deliberately **no** `/admin/register`.

## Session revocation rules

| Event | Current device | Other devices |
|---|---|---|
| Logout | revoked | kept |
| "Sign out other devices" | kept | revoked |
| Password change (self-service) | kept | revoked |
| Password reset (forgot / forced) | revoked | revoked |
| 2FA reset by Super Admin | revoked | revoked |
| Account disabled / suspended | revoked | revoked |
| Role changed | revoked | revoked |

## Security

* Separate `JWT_ADMIN_SECRET` — **no fallback** to the customer secret; missing
  or duplicated in production is a hard startup failure.
* TOTP secrets are AES-256-GCM encrypted at rest under a key derived from the
  admin secret (`ADMIN_ENCRYPTION_KEY` to rotate independently).
* Recovery codes are bcrypt-hashed, single-use, and shown exactly once.
* Invitation and reset tokens are 48 random bytes, stored only as SHA-256
  hashes, single-use via compare-and-set, and never logged.
* Login, 2FA and step-up failures are rate-limited per IP (throttler) and per
  account (`failed_login_attempts` + lockout).
* Wrong password, unknown email and disabled account are indistinguishable —
  same message, same work — so the endpoint is not an enumeration oracle.
* No administrator can act on their own account through the management
  endpoints, and no one can edit the permissions of their own role.
* The last active Super Admin cannot be disabled, demoted or 2FA-reset.

## Audit

Every authentication, session, invitation, password, 2FA and account-lifecycle
event is written to `audit_logs` with actor id/email/role snapshots, request
and session ids, IP, user agent, outcome, and before/after values. Redaction is
applied inside `AuditService` so no call site can leak a secret. The table is
append-only, enforced by a database trigger (migration 0071) — there is no
`audit:write` or `audit:delete` permission for anyone, Super Admin included.

## Configuration

| Variable | Required | Notes |
|---|---|---|
| `JWT_ADMIN_SECRET` | production | ≥32 chars, must differ from `JWT_ACCESS_SECRET` |
| `ADMIN_APP_URL` | recommended | Origin used for invitation and reset links |
| `ADMIN_ENCRYPTION_KEY` | optional | Derived from the admin secret when unset |
| `ADMIN_BOOTSTRAP_TOKEN` | first run only | Remove after the first Super Admin exists |
| `RESEND_API_KEY` | recommended | Security emails; absence degrades to a log line, never blocks an action |

## Dependencies

`AuthModule` (TokenService, AuthCookieService), global `RbacModule` and
`AuditModule`.
