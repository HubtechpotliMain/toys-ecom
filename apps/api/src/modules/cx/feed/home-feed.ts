import { fnv1a } from '../../../common/utils/feature-flags';

/**
 * The order of the home "Aapke liye" feed.
 *
 * One ranked list of every visible product is built from a few simple
 * signals and served in slices, so a shopper can scroll the whole shop once
 * with no product repeated and no page depending on the one before it:
 *
 *   - what the shopper has been looking at (only with consent; see the service)
 *   - what many people look at
 *   - what is new
 *   - what is discounted
 *   - a shuffled tail, so the shop is not always the same twelve toys
 *
 * Pure: the same pools, seed and weights always give the same list. That is
 * what makes a cursor of "position 48 in today's list" safe to hand back.
 *
 * Rules that keep it honest and browsable:
 *   - a product appears once;
 *   - out-of-stock products come last, never mixed in;
 *   - no more than two products in a row from one category, and no more than
 *     three in any twelve, while another choice exists;
 *   - the first few of "popular", "new" and "deals" are what the rails higher
 *     up the home page already show, so they come later here, not first.
 */

/** How many of every 20 places each signal gets. */
export interface FeedWeights {
  affinity: number;
  trending: number;
  fresh: number;
  deals: number;
  explore: number;
}

/** Affinity 40%, trending 25%, new 15%, deals 10%, exploration 10%. */
export const FEED_WEIGHTS: FeedWeights = { affinity: 8, trending: 5, fresh: 3, deals: 2, explore: 2 };

export interface FeedPools {
  /** Every visible product id, most viewed first. */
  trending: string[];
  /** The same products, newest first. */
  fresh: string[];
  /** The same products, biggest discount first. */
  deals: string[];
  categoryOf: Map<string, string | null>;
  inStock: Set<string>;
}

export interface FeedOptions {
  /** Changes the shuffled parts; the feed is stable for one seed. */
  seed: string;
  /** Categories this shopper has shown interest in. Empty or missing = nobody in particular. */
  affinityCategories?: string[];
  weights?: FeedWeights;
}

/** How many of the leading products of each rail-like pool are held back (the rails above show about eight). */
export const RAIL_SIZE = 8;
/** …and how far down their own pool they are moved. */
const HOLD_BACK = 48;
const IN_A_ROW = 2;
const WINDOW = 12;
const PER_WINDOW = 3;
/** How far down a pool to look for a product that keeps the variety, before taking the next one anyway. */
const LOOKAHEAD = 40;

type PoolName = keyof FeedWeights;
const FALLBACK: PoolName[] = ['trending', 'fresh', 'deals', 'explore'];

/** Small seeded generator (mulberry32): same seed, same sequence. */
function generator(seed: string): () => number {
  let a = fnv1a(seed) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Move the products the rails already show further down their pool, keeping everything else in order. */
function holdBack(ids: string[], shown: Set<string>): string[] {
  const rest = ids.filter((id) => !shown.has(id));
  const held = ids.filter((id) => shown.has(id));
  return [...rest.slice(0, HOLD_BACK), ...held, ...rest.slice(HOLD_BACK)];
}

export function buildHomeFeed(pools: FeedPools, options: FeedOptions): string[] {
  const weights = options.weights ?? FEED_WEIGHTS;
  const random = generator(options.seed);
  const everything = [...new Set([...pools.trending, ...pools.fresh, ...pools.deals])];
  const available = (ids: string[]) => ids.filter((id) => pools.inStock.has(id));

  const railProducts = new Set([
    ...available(pools.trending).slice(0, RAIL_SIZE),
    ...available(pools.fresh).slice(0, RAIL_SIZE),
    ...available(pools.deals).slice(0, RAIL_SIZE),
  ]);
  const liked = new Set(options.affinityCategories ?? []);
  const queues: Record<PoolName, string[]> = {
    affinity: liked.size ? available(pools.trending).filter((id) => liked.has(pools.categoryOf.get(id) ?? '')) : [],
    trending: holdBack(available(pools.trending), railProducts),
    fresh: holdBack(available(pools.fresh), railProducts),
    deals: holdBack(available(pools.deals), railProducts),
    explore: shuffled(available(everything), random),
  };
  const next: Record<PoolName, number> = { affinity: 0, trending: 0, fresh: 0, deals: 0, explore: 0 };

  // Which signal fills each of 20 places. Nobody in particular: the affinity
  // places go to "popular". Reshuffled every 20 so the feed has no visible beat.
  const cycle: PoolName[] = [];
  for (const name of Object.keys(weights) as PoolName[]) {
    const pool = name === 'affinity' && !queues.affinity.length ? 'trending' : name;
    for (let i = 0; i < weights[name]; i++) cycle.push(pool);
  }

  const used = new Set<string>();
  const feed: string[] = [];
  const keepsVariety = (id: string) => {
    const category = pools.categoryOf.get(id) ?? null;
    if (category === null) return true;
    const recent = feed.slice(-(WINDOW - 1)).map((f) => pools.categoryOf.get(f) ?? null);
    if (recent.length >= IN_A_ROW && recent.slice(-IN_A_ROW).every((c) => c === category)) return false;
    return recent.filter((c) => c === category).length < PER_WINDOW;
  };
  /** The next unused product of a pool: one that keeps the variety, or (`anything`) simply the next one. */
  const take = (name: PoolName, anything: boolean): string | null => {
    const queue = queues[name];
    while (next[name] < queue.length && used.has(queue[next[name]]!)) next[name] += 1;
    for (let i = next[name], seen = 0; i < queue.length && seen < LOOKAHEAD; i++) {
      const id = queue[i]!;
      if (used.has(id)) continue;
      if (anything || keepsVariety(id)) return id;
      seen += 1;
    }
    return null;
  };

  const total = queues.explore.length;
  let pattern: PoolName[] = [];
  while (feed.length < total) {
    if (feed.length % cycle.length === 0) pattern = shuffled(cycle, random);
    const wanted = pattern[feed.length % cycle.length]!;
    // The wanted signal if it has a product that keeps the variety; else
    // another signal that has one (a shopper who likes cars still gets at
    // most three cars in twelve); only when nothing anywhere would keep it
    // (the tail of the list, one big category left) the rule gives way.
    let id: string | null = null;
    for (const anything of [false, true]) {
      for (const name of [wanted, ...FALLBACK]) {
        id = take(name, anything);
        if (id) break;
      }
      if (id) break;
    }
    if (!id) break;
    used.add(id);
    feed.push(id);
  }

  // Out of stock: still findable at the very end, never in the way.
  for (const id of pools.trending) if (!pools.inStock.has(id) && !used.has(id)) feed.push(id);
  return feed;
}

// ── cursor ───────────────────────────────────────────────────────────────

export const FEED_VERSION = 1;
export const FEED_PAGE_DEFAULT = 24;
export const FEED_PAGE_MAX = 48;
/** No shop of this kind has more products than this; a larger position is not a real cursor. */
export const FEED_MAX_POSITION = 20_000;

export interface FeedCursor {
  /** Format version: an old cursor is refused, not misread. */
  v: number;
  /** The seed of the list being read (a day, `YYYYMMDD`). */
  s: string;
  /** How many products have been served. */
  p: number;
}

/**
 * The cursor is opaque to the storefront but holds nothing secret and
 * nothing about the shopper: a version, the day's seed and a position.
 */
export function encodeCursor(cursor: FeedCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

/** `null` for anything that is not exactly a cursor this version issued. */
export function decodeCursor(raw: unknown): FeedCursor | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 120 || !/^[A-Za-z0-9_-]+$/.test(raw)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const { v, s, p, ...extra } = parsed as Record<string, unknown>;
  if (Object.keys(extra).length > 0) return null;
  if (v !== FEED_VERSION || typeof s !== 'string' || !/^\d{8}$/.test(s)) return null;
  if (typeof p !== 'number' || !Number.isInteger(p) || p < 0 || p > FEED_MAX_POSITION) return null;
  return { v, s, p };
}

/** Today's seed in India (the feed turns over at midnight IST, not UTC). */
export function daySeed(now: Date = new Date()): string {
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10).replace(/-/g, '');
}

export function clampPageSize(raw: unknown): number {
  const n = typeof raw === 'string' && /^\d{1,3}$/.test(raw) ? Number(raw) : typeof raw === 'number' ? raw : NaN;
  if (!Number.isInteger(n) || n < 1) return FEED_PAGE_DEFAULT;
  return Math.min(n, FEED_PAGE_MAX);
}

/** The categories a shopper has looked at most, from the products they viewed (most recent first). */
export function affinityFromViews(viewedProductIds: string[], categoryOf: Map<string, string | null>, max = 3): string[] {
  const counts = new Map<string, number>();
  for (const id of viewedProductIds) {
    const category = categoryOf.get(id);
    if (category) counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  return [...counts]
    // One glance at a product is not an interest.
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, max)
    .map(([category]) => category);
}
