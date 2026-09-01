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
} as const;

export const DEFAULT_CUSTOMER_ROLE = 'customer';
export const OTP_EXPIRY_MINUTES = 10;
export const MAX_OTP_ATTEMPTS = 5;

export const MAX_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
export const REFRESH_TTL_MS = 7 * 86400000;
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
export const ADMIN_SESSION_TTL_MS = 8 * 3600000;
