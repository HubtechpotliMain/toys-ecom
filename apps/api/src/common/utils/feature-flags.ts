/**
 * Staged-rollout flags for shopper-facing changes.
 *
 * A flag is `off`, `on`, or a whole percentage `0`-`100` (set as an API
 * environment variable). Unset means ON in development and test and OFF
 * everywhere else: nothing new reaches shoppers until the owner switches it on.
 *
 * A percentage is stable per visitor and independent per flag:
 * `mix32(fnv1a(visitorId + ":" + flagName)) mod 100`. The visitor id is the guest
 * id (or user id); it is hashed, never stored. A visitor with no id is
 * treated as bucket 99, the last to get a feature.
 *
 * The storefront uses the same function (`apps/web/lib/flags.ts`) so both
 * sides put a visitor in the same bucket.
 */
export const ROLLOUT_FLAGS = [
  'SEARCH_HINGLISH_V2',
  'SEARCH_LLM_REWRITE',
  'SEARCH_HYBRID',
  'PLP_CONTINUOUS_SCROLL',
  'HOME_FEED_ENABLED',
] as const;
export type RolloutFlag = (typeof ROLLOUT_FLAGS)[number];

/** Flags that stay off everywhere, production or not, until the owner says otherwise. */
const OFF_UNLESS_SET = new Set<RolloutFlag>(['SEARCH_LLM_REWRITE', 'SEARCH_HYBRID']);

/** `on`, `off`, or the share of visitors (0-100) who get the feature. */
export type FlagValue = 'on' | 'off' | number;

export const FLAG_VALUE_PATTERN = /^(on|off|true|false|100|[1-9]?\d)$/i;

export function parseFlagValue(raw: string | undefined | null, fallback: FlagValue): FlagValue {
  const v = (raw ?? '').trim().toLowerCase();
  if (!v) return fallback;
  if (v === 'on' || v === 'true') return 'on';
  if (v === 'off' || v === 'false') return 'off';
  if (/^(100|[1-9]?\d)$/.test(v)) {
    const n = Number(v);
    return n >= 100 ? 'on' : n <= 0 ? 'off' : n;
  }
  // An unreadable value must never switch a feature on by accident.
  return 'off';
}

/** 32-bit FNV-1a. Small, dependency-free and identical in the browser. */
export function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Final mixing step (the 32-bit murmur3 finaliser). FNV-1a alone lets two
 * flag names that differ by a letter put the same visitors in the same
 * buckets; this makes the buckets of different flags independent.
 */
export function mix32(hash: number): number {
  let h = hash >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export function rolloutBucket(flag: string, visitorId: string | null | undefined): number {
  if (!visitorId) return 99;
  return mix32(fnv1a(`${visitorId}:${flag}`)) % 100;
}

export function isFlagOn(value: FlagValue, flag: string, visitorId?: string | null): boolean {
  if (value === 'on') return true;
  if (value === 'off') return false;
  return rolloutBucket(flag, visitorId) < value;
}

export function flagValue(flag: RolloutFlag, env: Record<string, string | undefined> = process.env): FlagValue {
  // Fail closed: only an environment that SAYS it is development or test gets
  // new features by default. An unset or unknown NODE_ENV counts as production.
  const development = env['NODE_ENV'] === 'development' || env['NODE_ENV'] === 'test';
  const fallback: FlagValue = !development || OFF_UNLESS_SET.has(flag) ? 'off' : 'on';
  return parseFlagValue(env[flag], fallback);
}

/** Is this flag on for this visitor? Read at call time, so a restart with a new value is all a flip needs. */
export function flagEnabled(flag: RolloutFlag, visitorId?: string | null, env: Record<string, string | undefined> = process.env): boolean {
  return isFlagOn(flagValue(flag, env), flag, visitorId);
}
