import { describe, expect, it, vi } from 'vitest';
import { browseCategories } from '../src/modules/search/search-recovery';
import type { RetrievalResult } from '../src/modules/search/engines/product-retrieval.service';

const result = (categoryCounts: Record<string, number>, engine: 'meilisearch' | 'database' = 'meilisearch'): RetrievalResult => ({
  ids: [],
  total: 768,
  engine,
  degraded: false,
  processingTimeMs: 1,
  categoryCounts,
  brandCounts: {},
});

const taxonomy = {
  bySlug: new Map([
    ['remote-control-rc', { kind: 'category', name: 'Remote Control & RC', href: '/categories/remote-control-rc' }],
    ['plush-soft-toys', { kind: 'category', name: 'Plush & Soft Toys', href: '/categories/plush-soft-toys' }],
    ['diecast', { kind: 'category', name: 'Diecast', href: '/categories/diecast' }],
    ['empty-shelf', { kind: 'category', name: 'Empty Shelf', href: '/categories/empty-shelf' }],
    ['rc-cars', { kind: 'subcategory', name: 'RC Cars', href: '/categories/remote-control-rc/rc-cars' }],
  ]),
};

function deps(counts: Record<string, number>, cached: unknown = null) {
  const retrieval = { retrieve: vi.fn(async () => result(counts)) };
  const vocabulary = { taxonomy: vi.fn(async () => taxonomy) };
  const store = new Map<string, unknown>();
  if (cached) store.set('browse:categories', cached);
  const cache = {
    get: vi.fn(async <T,>(type: string, id: string) => (store.get(`${type}:${id}`) as T) ?? null),
    set: vi.fn(async (type: string, id: string, value: unknown) => void store.set(`${type}:${id}`, value)),
  };
  return { retrieval, vocabulary, cache };
}

describe('browseCategories: where to go when a search finds nothing', () => {
  it('lists the biggest top-level categories with the engine’s own counts, largest first', async () => {
    const d = deps({ diecast: 40, 'remote-control-rc': 87, 'rc-cars': 60, 'plush-soft-toys': 87, 'empty-shelf': 0, 'not-in-taxonomy': 12 });
    const list = await browseCategories(d.retrieval, d.vocabulary, d.cache);
    expect(list).toEqual([
      // Equal counts fall back to the name, so the order never flips between requests.
      { slug: 'plush-soft-toys', name: 'Plush & Soft Toys', href: '/categories/plush-soft-toys', count: 87 },
      { slug: 'remote-control-rc', name: 'Remote Control & RC', href: '/categories/remote-control-rc', count: 87 },
      { slug: 'diecast', name: 'Diecast', href: '/categories/diecast', count: 40 },
    ]);
  });

  it('asks the engine about the whole catalogue: no words, no filters, facets on', async () => {
    const d = deps({ diecast: 40 });
    await browseCategories(d.retrieval, d.vocabulary, d.cache);
    expect(d.retrieval.retrieve).toHaveBeenCalledWith({ text: '', filters: {}, limit: 1, offset: 0, facets: true, prefixLastWord: false });
  });

  it('never shows a category with no products, a subcategory, or a slug with no page', async () => {
    const d = deps({ 'empty-shelf': 0, 'rc-cars': 60, 'not-in-taxonomy': 12 });
    expect(await browseCategories(d.retrieval, d.vocabulary, d.cache)).toEqual([]);
  });

  it('keeps to the limit', async () => {
    const d = deps({ diecast: 40, 'remote-control-rc': 87, 'plush-soft-toys': 50 });
    expect((await browseCategories(d.retrieval, d.vocabulary, d.cache, 2)).map((c) => c.slug)).toEqual(['remote-control-rc', 'plush-soft-toys']);
  });

  it('is asked of the engine once and then served from the cache', async () => {
    const d = deps({ diecast: 40 });
    const first = await browseCategories(d.retrieval, d.vocabulary, d.cache);
    const second = await browseCategories(d.retrieval, d.vocabulary, d.cache);
    expect(second).toEqual(first);
    expect(d.retrieval.retrieve).toHaveBeenCalledTimes(1);
    expect(d.cache.set).toHaveBeenCalledWith('browse', 'categories', first, 600);
  });

  it('gives nothing, and caches nothing, when the engine has no counts (the Postgres fallback)', async () => {
    const d = deps({});
    expect(await browseCategories(d.retrieval, d.vocabulary, d.cache)).toEqual([]);
    expect(d.cache.set).not.toHaveBeenCalled();
  });

  it('works when the cache is down', async () => {
    const d = deps({ diecast: 40 });
    d.cache.get.mockRejectedValue(new Error('redis down'));
    d.cache.set.mockRejectedValue(new Error('redis down'));
    expect(await browseCategories(d.retrieval, d.vocabulary, d.cache)).toHaveLength(1);
  });
});
