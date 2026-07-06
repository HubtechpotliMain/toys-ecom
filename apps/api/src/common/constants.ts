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
} as const;

export const DEFAULT_CUSTOMER_ROLE = 'customer';
export const OTP_EXPIRY_MINUTES = 10;
export const MAX_OTP_ATTEMPTS = 5;
