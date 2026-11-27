export const DRIZZLE = Symbol('DRIZZLE');
export const REDIS_CLIENT = Symbol('REDIS_CLIENT');

export const CACHE_TTL = {
  SHORT: 60,
  MEDIUM: 300,
  LONG: 3600,
} as const;

export const QUEUE_NAMES = {
  EMAIL: 'email',
  SEARCH_SYNC: 'search-sync',
  WEBHOOKS: 'webhooks',
  BULK_OPS: 'bulk-ops',
  PUBLISH_SCHEDULER: 'publish-scheduler',
  ANALYTICS_ROLLUP: 'analytics-rollup',
  /** Phase 15.1 — Analytics Event Gateway + KPI rollups */
  ANALYTICS: 'analytics',
  PRODUCT_IMPORT: 'product-import',
  MEDIA_PROCESS: 'media-process',
  /** Phase 10.3 — reserved for async AI jobs */
  AI: 'ai',
  /** Phase 13 — reserved for marketing automation jobs */
  MARKETING: 'marketing',
  /** Phase 16 — Customer Experience event processing + rec jobs */
  CX: 'cx',
  /** Phase 17 — Performance metrics snapshots + benchmarks */
  PERFORMANCE: 'performance',
  /** Phase 17.4 — SEO sitemap + meta generation jobs */
  SEO: 'seo',
  /** Post-confirmation fulfilment work: invoice PDF, confirmation email, loyalty accrual. */
  ORDER_POST_CONFIRM: 'order-post-confirm',
  /** Expo push delivery — drains the push_notifications outbox. */
  PUSH: 'push',
  /** Customer notifications for manual courier updates — drains shipment_notification_outbox. */
  SHIPMENT_NOTIFY: 'shipment-notify',
} as const;

export const DEFAULT_CUSTOMER_ROLE = 'customer';
export const OTP_EXPIRY_MINUTES = 10;
export const MAX_OTP_ATTEMPTS = 5;

export const MAX_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
export const REFRESH_TTL_MS = 30 * 86400000;
// Customer OTP/magic-link login defaults to rememberMe: true (see
// verifyLoginOtp in auth.service.ts), so this is the TTL nearly every
// storefront customer actually gets. 180 days matches the "stay signed in
// for months, like Flipkart/Amazon" expectation — and it's a genuine sliding
// window: auth.service.ts `refresh()` re-grants the full 180 days on every
// silent refresh (which happens automatically, well before the 15-minute
// access token expires, on any active visit), so an actively-shopping
// customer effectively never sees this ceiling. It only bites if the device
// sits completely untouched for 180 straight days.
export const REFRESH_TTL_REMEMBER_MS = 180 * 86400000;
/**
 * How long after a refresh token is rotated it may still be replayed.
 *
 * Once the 15-minute access token expires, a single page load fires several
 * API calls at once and they all attempt a refresh with the same cookie. Those
 * siblings are legitimate, not theft. This window lets them through; anything
 * presenting a rotated token later than this is treated as genuine reuse and
 * still triggers the full family revocation.
 */
export const REFRESH_ROTATION_GRACE_MS = 60_000;

// ─── Admin authentication policy ────────────────────────────────────────────

/**
 * Admin DEVICE session lifetimes (absolute ceiling, idle window, rotation
 * grace) are configurable and live in
 * `modules/admin-auth/admin-session.policy.ts`. They are enforced on the
 * session row by the server; the cookie expiry is only a hint to the browser.
 *
 * A long session is safe because of three things enforced elsewhere:
 *
 *   1. The access token stays short (`ADMIN_ACCESS_TOKEN_EXPIRES_IN`), so a
 *      leaked bearer token is useless within minutes.
 *   2. Every request re-checks the session row (`AdminAuthGuard`), so
 *      revocation is immediate and server-side, not cookie-deletion theatre.
 *   3. Privileges are re-resolved from the database on every request and
 *      `security_version` invalidates tokens the moment a role changes, so a
 *      long session never means long-lived *privilege*.
 */

/**
 * Admin access-token lifetime. Was 8 hours, which meant a demoted or disabled
 * admin kept their old `role` claim — and therefore the super-admin bypass —
 * for up to 8 hours. Short tokens plus silent refresh give the same UX with a
 * minutes-wide, not hours-wide, window of stale authority.
 */
export const ADMIN_ACCESS_TOKEN_EXPIRES_IN = '15m';
export const ADMIN_ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

/** How long a step-up re-authentication remains valid for sensitive operations. */
export const ADMIN_STEP_UP_TTL_MS = 5 * 60 * 1000;

/** Invitation links are short-lived; Super Admin can re-send without duplicating the account. */
export const ADMIN_INVITATION_TTL_MS = 72 * 3600000;

/** Password-reset links expire fast — the shortest window that survives email latency. */
export const ADMIN_PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

/** Backup codes issued per enrolment. */
export const ADMIN_RECOVERY_CODE_COUNT = 10;

/** Recent password hashes retained to block immediate reuse. */
export const ADMIN_PASSWORD_HISTORY_LIMIT = 5;

/** Consecutive failed TOTP/recovery attempts before the account locks. */
export const ADMIN_MAX_2FA_ATTEMPTS = 5;

/**
 * Lifetime of the short-lived, single-purpose token issued after a correct
 * password but before the second factor. It authorises ONLY the 2FA step — it
 * is not an access token and grants no API permissions.
 */
export const ADMIN_MFA_CHALLENGE_TTL_MS = 5 * 60 * 1000;
