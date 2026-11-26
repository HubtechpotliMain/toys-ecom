/**
 * Staged-rollout flags on the storefront.
 *
 * The values come from the API at runtime (`GET /settings/public`, which the
 * storefront keeps for 60 seconds), not from build variables: a stop-rule
 * flip reaches shoppers in about a minute without a rebuild.
 *
 * A flag is `on`, `off`, or the percentage of visitors (0-100) who get the
 * feature. The percentage is stable per visitor and independent per flag,
 * and uses the SAME function as the API
 * (`apps/api/src/common/utils/feature-flags.ts`), so both sides put a
 * visitor in the same bucket. The visitor is the anonymous guest id; it is
 * hashed here and never sent anywhere by this code.
 */
export const STOREFRONT_FLAGS = ['PLP_CONTINUOUS_SCROLL', 'HOME_FEED_ENABLED'] as const;
export type StorefrontFlag = (typeof STOREFRONT_FLAGS)[number];
export type FlagValue = 'on' | 'off' | number;
export type StorefrontFlagValues = Record<StorefrontFlag, FlagValue>;

/** Everything off: what a visitor gets when the settings cannot be read. */
export const FLAGS_OFF: StorefrontFlagValues = { PLP_CONTINUOUS_SCROLL: 'off', HOME_FEED_ENABLED: 'off' };

/** Read the flag values out of the public settings payload. Anything unreadable is off. */
export function readFlagValues(settings: unknown): StorefrontFlagValues {
  const raw = (settings as { flags?: Record<string, unknown> } | null | undefined)?.flags;
  const out: StorefrontFlagValues = { ...FLAGS_OFF };
  if (!raw || typeof raw !== 'object') return out;
  for (const flag of STOREFRONT_FLAGS) {
    const v = raw[flag];
    if (v === 'on') out[flag] = 'on';
    else if (typeof v === 'number' && Number.isInteger(v) && v > 0 && v < 100) out[flag] = v;
    else if (typeof v === 'number' && v >= 100) out[flag] = 'on';
  }
  return out;
}

/** 32-bit FNV-1a. */
export function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** The 32-bit murmur3 finaliser: makes the buckets of different flags independent. */
export function mix32(hash: number): number {
  let h = hash >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** 0-99. A visitor with no id is bucket 99: the last to get a feature. */
export function rolloutBucket(flag: string, visitorId: string | null | undefined): number {
  if (!visitorId) return 99;
  return mix32(fnv1a(`${visitorId}:${flag}`)) % 100;
}

export function isFlagOn(value: FlagValue, flag: string, visitorId?: string | null): boolean {
  if (value === 'on') return true;
  if (value === 'off') return false;
  return rolloutBucket(flag, visitorId) < value;
}

/** The anonymous guest id from its cookie, in the browser; null on the server or when absent. */
export function readGuestIdCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|; )guest_id=([^;]*)/);
  return match ? decodeURIComponent(match[1]!) : null;
}
