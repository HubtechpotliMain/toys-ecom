import { describe, expect, it } from 'vitest';
import { loadSnapshot } from '../scripts/search/golden/catalogue-snapshot';
import {
  affinityFromViews,
  buildHomeFeed,
  clampPageSize,
  daySeed,
  decodeCursor,
  encodeCursor,
  FEED_MAX_POSITION,
  FEED_PAGE_DEFAULT,
  FEED_PAGE_MAX,
  FEED_VERSION,
  RAIL_SIZE,
  type FeedPools,
} from '../src/modules/cx/feed/home-feed';

/** Pools built from the real catalogue snapshot (768 products), the way the service builds them. */
function snapshotPools(): FeedPools {
  const products = loadSnapshot().products;
  const discount = (p: { mrp: number | null; sellingPrice: number }) => (p.mrp && p.mrp > p.sellingPrice ? (p.mrp - p.sellingPrice) / p.mrp : 0);
  const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
  return {
    // The snapshot has no view counts: review count stands in for "popular".
    trending: [...products].sort((a, b) => (b.reviewCount ?? 0) - (a.reviewCount ?? 0) || byId(a, b)).map((p) => p.id),
    fresh: [...products].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)) || byId(a, b)).map((p) => p.id),
    deals: [...products].sort((a, b) => discount(b as never) - discount(a as never) || byId(a, b)).map((p) => p.id),
    categoryOf: new Map(products.map((p) => [p.id, p.categoryId])),
    inStock: new Set(products.filter((p) => p.inStock).map((p) => p.id)),
  };
}

const pools = snapshotPools();
const feed = buildHomeFeed(pools, { seed: '20261126' });

describe('the home feed order', () => {
  it('shows every product exactly once', () => {
    expect(feed).toHaveLength(pools.trending.length);
    expect(new Set(feed).size).toBe(feed.length);
    expect(new Set(feed)).toEqual(new Set(pools.trending));
  });

  it('is the same list every time for the same day, and a different one the next day', () => {
    expect(buildHomeFeed(pools, { seed: '20261126' })).toEqual(feed);
    const tomorrow = buildHomeFeed(pools, { seed: '20261127' });
    expect(tomorrow).not.toEqual(feed);
    expect(new Set(tomorrow)).toEqual(new Set(feed));
  });

  it('puts every out-of-stock product after every product that can be bought', () => {
    const firstUnavailable = feed.findIndex((id) => !pools.inStock.has(id));
    if (firstUnavailable === -1) return;
    expect(feed.slice(firstUnavailable).every((id) => !pools.inStock.has(id))).toBe(true);
    expect(feed.slice(0, firstUnavailable).every((id) => pools.inStock.has(id))).toBe(true);
  });

  it('never shows more than two in a row, or three in twelve, from one category in the first 300', () => {
    const cats = feed.slice(0, 300).map((id) => pools.categoryOf.get(id));
    for (let i = 2; i < cats.length; i++) {
      expect(cats[i] === cats[i - 1] && cats[i] === cats[i - 2], `three in a row at ${i}`).toBe(false);
    }
    for (let i = 0; i + 12 <= cats.length; i++) {
      const counts = new Map<unknown, number>();
      for (const c of cats.slice(i, i + 12)) counts.set(c, (counts.get(c) ?? 0) + 1);
      expect(Math.max(...counts.values()), `window at ${i}`).toBeLessThanOrEqual(3);
    }
  });

  it('does not open with the products the rails above already show', () => {
    const available = (ids: string[]) => ids.filter((id) => pools.inStock.has(id));
    const onRails = new Set([...available(pools.trending).slice(0, RAIL_SIZE), ...available(pools.fresh).slice(0, RAIL_SIZE), ...available(pools.deals).slice(0, RAIL_SIZE)]);
    expect(feed.slice(0, 24).filter((id) => onRails.has(id))).toEqual([]);
    // They are not hidden: they come later.
    expect([...onRails].every((id) => feed.includes(id))).toBe(true);
  });

  it('mixes the signals: the first screen has popular, new and discounted products', () => {
    const first = new Set(feed.slice(0, 40));
    const share = (pool: string[]) => pool.slice(0, 120).filter((id) => first.has(id)).length;
    expect(share(pools.trending)).toBeGreaterThanOrEqual(5);
    expect(share(pools.fresh)).toBeGreaterThanOrEqual(3);
    expect(share(pools.deals)).toBeGreaterThanOrEqual(2);
  });

  it('leans towards what the shopper has been looking at, without becoming only that', () => {
    const counts = new Map<string, number>();
    for (const id of pools.trending) {
      const c = pools.categoryOf.get(id);
      if (c && pools.inStock.has(id)) counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    // A mid-sized category: big enough to fill its share, small enough to stand out.
    const liked = [...counts].sort((a, b) => a[1] - b[1]).find(([, n]) => n >= 40)![0];
    const personal = buildHomeFeed(pools, { seed: '20261126', affinityCategories: [liked] });
    const inFirst = (list: string[]) => list.slice(0, 48).filter((id) => pools.categoryOf.get(id) === liked).length;
    expect(inFirst(personal)).toBeGreaterThan(inFirst(feed));
    // The variety rule still holds: at most 3 in 12, so at most 12 in 48.
    expect(inFirst(personal)).toBeLessThanOrEqual(12);
    expect(new Set(personal)).toEqual(new Set(feed));
  });

  it('copes with a tiny or empty catalogue', () => {
    expect(buildHomeFeed({ trending: [], fresh: [], deals: [], categoryOf: new Map(), inStock: new Set() }, { seed: 'x' })).toEqual([]);
    const three = { trending: ['a', 'b', 'c'], fresh: ['c', 'b', 'a'], deals: ['b', 'a', 'c'], categoryOf: new Map([['a', 'k'], ['b', 'k'], ['c', 'k']]), inStock: new Set(['a', 'c']) };
    const out = buildHomeFeed(three, { seed: 'x' });
    expect(out).toHaveLength(3);
    expect(out[2]).toBe('b');
  });
});

describe('the feed cursor', () => {
  it('round-trips', () => {
    const c = { v: FEED_VERSION, s: '20261126', p: 48 };
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
  });

  it('holds a version, a day and a position, and nothing about the shopper', () => {
    const decoded = JSON.parse(Buffer.from(encodeCursor({ v: FEED_VERSION, s: '20261126', p: 24 }), 'base64url').toString());
    expect(Object.keys(decoded).sort()).toEqual(['p', 's', 'v']);
  });

  it.each([
    ['nothing', ''],
    ['not base64url', 'a b c'],
    ['not JSON', Buffer.from('hello').toString('base64url')],
    ['an array', Buffer.from('[1,2]').toString('base64url')],
    ['another version', encodeCursor({ v: 99, s: '20261126', p: 0 })],
    ['a seed that is not a day', encodeCursor({ v: FEED_VERSION, s: 'DROP TABLE', p: 0 })],
    ['a negative position', encodeCursor({ v: FEED_VERSION, s: '20261126', p: -1 })],
    ['a fractional position', encodeCursor({ v: FEED_VERSION, s: '20261126', p: 1.5 })],
    ['an absurd position', encodeCursor({ v: FEED_VERSION, s: '20261126', p: FEED_MAX_POSITION + 1 })],
    ['an extra field', Buffer.from(JSON.stringify({ v: FEED_VERSION, s: '20261126', p: 0, userId: 'x' })).toString('base64url')],
    ['something very long', 'A'.repeat(500)],
  ])('refuses %s', (_name, raw) => {
    expect(decodeCursor(raw)).toBeNull();
  });

  it('refuses anything that is not a string', () => {
    for (const raw of [undefined, null, 5, {}, ['x']]) expect(decodeCursor(raw)).toBeNull();
  });

  it('clamps the page size to 1..48, default 24', () => {
    expect(clampPageSize(undefined)).toBe(FEED_PAGE_DEFAULT);
    expect(clampPageSize('abc')).toBe(FEED_PAGE_DEFAULT);
    expect(clampPageSize('0')).toBe(FEED_PAGE_DEFAULT);
    expect(clampPageSize('-5')).toBe(FEED_PAGE_DEFAULT);
    expect(clampPageSize('12')).toBe(12);
    expect(clampPageSize('500')).toBe(FEED_PAGE_MAX);
    expect(clampPageSize('1e3')).toBe(FEED_PAGE_DEFAULT);
  });

  it('turns the day over at midnight in India', () => {
    expect(daySeed(new Date('2026-11-26T18:29:00Z'))).toBe('20261126');
    expect(daySeed(new Date('2026-11-26T18:30:00Z'))).toBe('20261127');
  });
});

describe('what a shopper has shown interest in', () => {
  const categoryOf = new Map<string, string | null>([['a', 'cars'], ['b', 'cars'], ['c', 'dolls'], ['d', 'dolls'], ['e', 'dolls'], ['f', 'blocks'], ['g', null]]);

  it('is the categories they viewed at least twice, most viewed first', () => {
    expect(affinityFromViews(['a', 'c', 'd', 'b', 'e', 'f', 'g'], categoryOf)).toEqual(['dolls', 'cars']);
  });

  it('is nothing after one glance, or for products no longer in the shop', () => {
    expect(affinityFromViews(['a'], categoryOf)).toEqual([]);
    expect(affinityFromViews(['zzz', 'yyy', 'zzz'], categoryOf)).toEqual([]);
    expect(affinityFromViews([], categoryOf)).toEqual([]);
  });

  it('keeps to three categories', () => {
    const many = new Map<string, string | null>();
    const views: string[] = [];
    for (const c of ['c1', 'c2', 'c3', 'c4', 'c5']) for (const n of [1, 2]) (many.set(`${c}-${n}`, c), views.push(`${c}-${n}`));
    expect(affinityFromViews(views, many)).toHaveLength(3);
  });
});
