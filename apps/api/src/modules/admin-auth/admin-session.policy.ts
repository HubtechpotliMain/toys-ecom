const DAY_MS = 86_400_000;

export interface AdminSessionPolicy {
  /** Hard ceiling measured from sign-in. Never extended by use. */
  absoluteTtlMs: number;
  /** A session unused for this long ends, even inside the absolute ceiling. */
  idleTtlMs: number;
  /** How long a just-retired credential, or an unconfirmed successor, is tolerated. */
  rotationGraceMs: number;
}

export const ADMIN_SESSION_POLICY_DEFAULTS = {
  absoluteDays: 90,
  idleDays: 30,
  rotationGraceSeconds: 60,
} as const;

function boundedNumber(raw: string | undefined, fallback: number, min: number, max: number) {
  if (raw == null || raw.trim() === '') return fallback;
  const value = Number(raw);
  // An unparseable or out-of-range value falls back rather than producing a
  // zero-length or effectively permanent session from a typo in a dashboard.
  if (!Number.isFinite(value) || value < min || value > max) return fallback;
  return value;
}

/**
 * Admin session lifetimes, read from the environment on each call so a change
 * to a Railway variable takes effect on the next deploy without code changes.
 *
 *   ADMIN_SESSION_ABSOLUTE_DAYS           1-365, default 90
 *   ADMIN_SESSION_IDLE_DAYS               1-365, default 30 (capped at absolute)
 *   ADMIN_SESSION_ROTATION_GRACE_SECONDS  5-300, default 60
 *
 * There is intentionally no way to configure a session that never ends.
 */
export function getAdminSessionPolicy(env: NodeJS.ProcessEnv = process.env): AdminSessionPolicy {
  const absoluteDays = boundedNumber(
    env.ADMIN_SESSION_ABSOLUTE_DAYS,
    ADMIN_SESSION_POLICY_DEFAULTS.absoluteDays,
    1,
    365,
  );
  const idleDays = Math.min(
    boundedNumber(env.ADMIN_SESSION_IDLE_DAYS, ADMIN_SESSION_POLICY_DEFAULTS.idleDays, 1, 365),
    absoluteDays,
  );
  const graceSeconds = boundedNumber(
    env.ADMIN_SESSION_ROTATION_GRACE_SECONDS,
    ADMIN_SESSION_POLICY_DEFAULTS.rotationGraceSeconds,
    5,
    300,
  );
  return {
    absoluteTtlMs: absoluteDays * DAY_MS,
    idleTtlMs: idleDays * DAY_MS,
    rotationGraceMs: graceSeconds * 1000,
  };
}

export type SessionEndOfLife = 'absolute' | 'idle' | null;

/**
 * Whether a session has reached an ordinary end of life.
 *
 * The absolute bound is the earlier of the stored `expires_at` and
 * `created_at + absoluteTtl`, so shortening the policy applies to sessions
 * created under a longer one, while a session can never outlive the expiry it
 * was issued with.
 */
export function sessionEndOfLife(
  session: { expiresAt: Date; createdAt: Date; lastActivityAt: Date },
  policy: AdminSessionPolicy,
  now: number = Date.now(),
): SessionEndOfLife {
  const absoluteEnd = Math.min(
    session.expiresAt.getTime(),
    session.createdAt.getTime() + policy.absoluteTtlMs,
  );
  if (now >= absoluteEnd) return 'absolute';
  if (now >= session.lastActivityAt.getTime() + policy.idleTtlMs) return 'idle';
  return null;
}

/** When this session will end if it is never used again from `now`. */
export function sessionValidUntil(
  session: { expiresAt: Date; createdAt: Date },
  policy: AdminSessionPolicy,
  now: number = Date.now(),
): Date {
  const absoluteEnd = Math.min(
    session.expiresAt.getTime(),
    session.createdAt.getTime() + policy.absoluteTtlMs,
  );
  return new Date(Math.min(absoluteEnd, now + policy.idleTtlMs));
}
