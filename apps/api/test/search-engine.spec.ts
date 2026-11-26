import { afterEach, describe, expect, it, vi } from 'vitest';
import { SearchGatewayService, SearchUnavailableError } from '../src/modules/search/engines/search-gateway.service';
import { ProductRetrievalService } from '../src/modules/search/engines/product-retrieval.service';
import { SearchService } from '../src/modules/search/search.service';
import { SpellCorrector } from '../src/modules/search/text/spell-corrector';
import { buildTaxonomyIndex } from '../src/modules/search/engines/search-vocabulary.service';

// ─── Gateway: timeouts, circuit breaker, readiness ───────────────────────────

function gatewayWith(client: Record<string, unknown>) {
  const gw = new SearchGatewayService({
    searchEnabled: true,
    meilisearchHost: 'https://meili.example.test',
    meilisearchApiKey: 'k',
  } as never);
  (gw as unknown as { client: unknown }).client = client;
  return gw;
}

describe('SearchGatewayService', () => {
  afterEach(() => vi.useRealTimers());

  it('wraps engine errors as SearchUnavailableError and opens the circuit after 3 failures', async () => {
    const search = vi.fn(async () => {
      throw new Error('connect ECONNREFUSED https://meili.example.test');
    });
    const gw = gatewayWith({ index: () => ({ search }) });
    for (let i = 0; i < 3; i++) {
      await expect(gw.search('products', 'car')).rejects.toBeInstanceOf(SearchUnavailableError);
    }
    expect(gw.circuitOpen).toBe(true);
    // Open circuit: fail fast without calling the engine.
    await expect(gw.search('products', 'car')).rejects.toMatchObject({ reason: 'circuit_open' });
    expect(search).toHaveBeenCalledTimes(3);
  });

  it('never leaks the host in the error message', async () => {
    const gw = gatewayWith({
      index: () => ({ search: async () => Promise.reject(new Error('fetch failed https://meili.example.test/indexes')) }),
    });
    const err = await gw.search('products', 'car').catch((e) => e as Error);
    expect(err.message).not.toContain('meili.example.test');
  });

  it('times out a hung search instead of holding the request', async () => {
    const gw = gatewayWith({ index: () => ({ search: () => new Promise(() => undefined) }) });
    const started = Date.now();
    await expect(gw.search('products', 'car')).rejects.toMatchObject({ reason: 'timeout' });
    expect(Date.now() - started).toBeLessThan(3000);
  });

  it('is not ready while the products index is empty or only partly built', async () => {
    let docs = 0;
    const gw = gatewayWith({ index: () => ({ getStats: async () => ({ numberOfDocuments: docs }) }) });
    gw.setExpectedDocumentsProvider(async () => 450);
    expect(await gw.isReady(true)).toBe(false);
    docs = 12; // a few live-sync upserts landed before the first full build
    expect(await gw.isReady(true)).toBe(false);
    docs = 449;
    expect(await gw.isReady(true)).toBe(true);
  });

  it('treats a missing index as not ready, not as an outage', async () => {
    const gw = gatewayWith({
      index: () => ({ getStats: async () => Promise.reject(new Error('Index `products` not found. index_not_found')) }),
    });
    for (let i = 0; i < 5; i++) expect(await gw.isReady(true)).toBe(false);
    expect(gw.circuitOpen).toBe(false);
  });

  it('reports disabled without touching a client', async () => {
    const gw = new SearchGatewayService({ searchEnabled: false } as never);
    expect(gw.enabled).toBe(false);
    await expect(gw.search('products', 'car')).rejects.toMatchObject({ reason: 'disabled' });
    expect(await gw.isReady()).toBe(false);
  });
});

// ─── Retrieval: engine vs bounded fallback ───────────────────────────────────

function retrievalWith(opts: { enabled: boolean; ready: boolean; search?: () => Promise<unknown> }) {
  const gateway = {
    enabled: opts.enabled,
    isReady: vi.fn(async () => opts.ready),
    search: vi.fn(opts.search ?? (async () => ({ hits: [{ id: 'm1' }], total: 1, processingTimeMs: 2, facetDistribution: {} }))),
  };
  const catalog = {
    listProducts: vi.fn(async () => [{ id: 'd1' }]),
    countProducts: vi.fn(async () => [{ count: 1 }]),
    findBrandBySlug: vi.fn(async () => []),
  };
  const vocabulary = { taxonomy: vi.fn(async () => buildTaxonomyIndex([], [])) };
  const svc = new ProductRetrievalService(gateway as never, catalog as never, vocabulary as never);
  return { svc, gateway, catalog };
}

describe('ProductRetrievalService', () => {
  const req = { text: 'car', filters: {}, limit: 10, offset: 0 };

  it('answers from Meilisearch when ready', async () => {
    const { svc, catalog } = retrievalWith({ enabled: true, ready: true });
    const r = await svc.retrieve(req);
    expect(r).toMatchObject({ ids: ['m1'], engine: 'meilisearch', degraded: false });
    expect(catalog.listProducts).not.toHaveBeenCalled();
  });

  it('falls back to Postgres — flagged degraded — when the engine fails', async () => {
    const { svc } = retrievalWith({
      enabled: true,
      ready: true,
      search: async () => {
        throw new SearchUnavailableError('down', 'error');
      },
    });
    expect(await svc.retrieve(req)).toMatchObject({ ids: ['d1'], engine: 'database', degraded: true });
  });

  it('uses Postgres while the index is still being built', async () => {
    const { svc, gateway } = retrievalWith({ enabled: true, ready: false });
    expect(await svc.retrieve(req)).toMatchObject({ engine: 'database', degraded: true });
    expect(gateway.search).not.toHaveBeenCalled();
  });

  it('is not "degraded" when search is deliberately disabled', async () => {
    const { svc } = retrievalWith({ enabled: false, ready: false });
    expect(await svc.retrieve(req)).toMatchObject({ engine: 'database', degraded: false });
  });

  it('bounds the fallback query with the requested page', async () => {
    const { svc, catalog } = retrievalWith({ enabled: false, ready: false });
    await svc.retrieve({ ...req, limit: 24, offset: 48 });
    expect(catalog.listProducts).toHaveBeenCalledWith(expect.objectContaining({ q: 'car', limit: 24, offset: 48 }));
  });

  it('rethrows programming errors instead of hiding them behind the fallback', async () => {
    const { svc } = retrievalWith({
      enabled: true,
      ready: true,
      search: async () => {
        throw new TypeError('bug');
      },
    });
    await expect(svc.retrieve(req)).rejects.toBeInstanceOf(TypeError);
  });
});

// ─── SearchService orchestration ─────────────────────────────────────────────

type Retrieve = (req: {
  text: string;
  matchingStrategy?: string;
  offset?: number;
  filters?: { maxPrice?: number; ageMin?: number };
}) => { ids: string[]; total: number; degraded?: boolean; engine?: string };

function serviceWith(retrieve: Retrieve, words: Array<[string, number]> = []) {
  const corrector = new SpellCorrector(
    words.map(([word, weight]) => ({ word, weight })),
    [{ word: 'hot wheels', weight: 3 }],
  );
  const cacheStore = new Map<string, unknown>();
  const cache = {
    get: vi.fn(async (_t: string, k: string) => cacheStore.get(k) ?? null),
    set: vi.fn(async (_t: string, k: string, v: unknown) => void cacheStore.set(k, v)),
    invalidateAllSearch: vi.fn(),
  };
  const retrieval = {
    retrieve: vi.fn(async (req: Parameters<Retrieve>[0]) => ({
      engine: 'meilisearch',
      degraded: false,
      processingTimeMs: 1,
      categoryCounts: {},
      brandCounts: {},
      ...retrieve(req),
    })),
  };
  const analytics = { trackSearch: vi.fn(async () => undefined) };
  const catalog = {
    listProducts: vi.fn(async ({ productIds }: { productIds: string[] }) => productIds.map((id) => ({ id }))),
    mapToSearchViews: vi.fn(async (rows: Array<{ id: string }>) => rows.map((r) => ({ id: r.id, name: `P ${r.id}` }))),
    findAgeDimension: vi.fn(async () => []),
    listBrands: vi.fn(async () => []),
  };
  const vocabulary = {
    getCorrector: vi.fn(async () => corrector),
    taxonomy: vi.fn(async () => buildTaxonomyIndex([], [])),
    popularQueries: vi.fn(async () => [{ query: 'rc car', count: 9 }]),
  };
  const gateway = { enabled: true, search: vi.fn(async () => ({ hits: [] })) };
  const ranking = { listRules: vi.fn(async () => []), applyRules: (_q: string, ids: string[]) => ids };
  const svc = new SearchService(
    gateway as never,
    {} as never,
    analytics as never,
    cache as never,
    ranking as never,
    {} as never,
    catalog as never,
    retrieval as never,
    vocabulary as never,
  );
  return { svc, retrieval, analytics, cache };
}

describe('SearchService', () => {
  const opts = { source: 'web' };

  it('auto-applies a confident correction and keeps the original reachable', async () => {
    const { svc } = serviceWith((r) => (r.text === 'puzzle' ? { ids: ['a', 'b'], total: 2 } : { ids: [], total: 0 }), [
      ['puzzle', 20],
    ]);
    const res = await svc.search('puzle', {}, 20, 0, opts);
    expect(res.correction).toEqual({ mode: 'auto', original: 'puzle', corrected: 'puzzle' });
    expect(res.total).toBe(2);
    expect(res.products.map((p) => p.id)).toEqual(['a', 'b']);
  });

  it('does not auto-correct when the shopper asked for the exact query', async () => {
    const { svc } = serviceWith((r) => (r.text === 'puzzle' ? { ids: ['a'], total: 1 } : { ids: [], total: 0 }), [['puzzle', 20]]);
    const res = await svc.search('puzle', {}, 20, 0, { ...opts, exact: true });
    expect(res.total).toBe(0);
    expect(res.correction).toMatchObject({ mode: 'suggest', corrected: 'puzzle', resultCount: 1 });
  });

  it('only suggests a low-confidence correction, never swaps the results', async () => {
    const { svc } = serviceWith((r) => (r.text === 'doll' ? { ids: ['d'], total: 1 } : { ids: [], total: 0 }), [['doll', 30]]);
    const res = await svc.search('dool', {}, 20, 0, opts);
    expect(res.total).toBe(0);
    expect(res.products).toEqual([]);
    expect(res.correction).toMatchObject({ mode: 'suggest', corrected: 'doll', resultCount: 1 });
  });

  it('is honest about brands the store does not carry', async () => {
    const { svc, retrieval } = serviceWith(() => ({ ids: [], total: 0 }), [['hot', 2], ['wheels', 2]]);
    const res = await svc.search('hot wheels', {}, 20, 0, opts);
    expect(res.total).toBe(0);
    expect(res.related).toContain('die cast car');
    expect(res.relaxed).toBe(false);
    // No partial "hot"-only match was attempted for a known no-stock brand.
    expect(retrieval.retrieve.mock.calls.some(([r]) => r.matchingStrategy === 'last' || r.matchingStrategy === 'frequency')).toBe(false);
  });

  it('still says so when a not-carried brand matches products incidentally', async () => {
    const { svc } = serviceWith(() => ({ ids: ['rod'], total: 1 }), [['hot', 2], ['wheels', 2]]);
    const res = await svc.search('hot wheels', {}, 20, 0, opts);
    expect(res.total).toBe(1);
    expect(res.related).toContain('die cast car');
  });

  it('matches whole words first and only falls back to a prefix for a cut-off word', async () => {
    const { svc, retrieval } = serviceWith(
      (r) => ((r as { prefixLastWord?: boolean }).prefixLastWord ? { ids: ['d1', 'd2', 'd3'], total: 3 } : { ids: [], total: 0 }),
      [['drone', 12]],
    );
    const res = await svc.search('dro', {}, 20, 0, opts);
    expect(res.total).toBe(3);
    expect(retrieval.retrieve.mock.calls[0]![0]).toMatchObject({ prefixLastWord: false });
  });

  it('keeps whole-word results when there are enough of them', async () => {
    const { svc, retrieval } = serviceWith(() => ({ ids: ['c1', 'c2', 'c3'], total: 40 }), [['car', 90]]);
    await svc.search('car', {}, 20, 0, opts);
    expect(retrieval.retrieve).toHaveBeenCalledTimes(1);
    expect(retrieval.retrieve.mock.calls[0]![0]).toMatchObject({ prefixLastWord: false });
  });

  it('returns an honest empty result for adult-intent queries, without suggestions', async () => {
    const { svc, retrieval, analytics } = serviceWith(() => ({ ids: ['x'], total: 5 }), [['adult', 3]]);
    const res = await svc.search('adult toys', {}, 20, 0, opts);
    expect(res.total).toBe(0);
    expect(res.correction).toBeNull();
    expect(retrieval.retrieve).not.toHaveBeenCalled();
    expect(analytics.trackSearch).toHaveBeenCalledTimes(1);
  });

  it('falls back to a labelled partial match for other multi-word misses', async () => {
    const { svc } = serviceWith((r) => (r.matchingStrategy === 'frequency' ? { ids: ['x'], total: 1 } : { ids: [], total: 0 }), [
      ['steel', 1],
      ['kitchen', 5],
    ]);
    const res = await svc.search('steel kitchen', {}, 20, 0, opts);
    expect(res.relaxed).toBe(true);
    expect(res.total).toBe(1);
  });

  it('applies price and age read from the words', async () => {
    const { svc, retrieval } = serviceWith(() => ({ ids: ['a'], total: 1 }), [['gift', 5]]);
    // The pre-Nov-2026 reader: 'gift' is still a word to match. (With the Hinglish pipeline it is intent; see search-hinglish.spec.ts.)
    const res = await svc.search('gift for 5 year old under 500', {}, 20, 0, { ...opts, hinglishV2: false });
    expect(retrieval.retrieve).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'gift', filters: expect.objectContaining({ maxPrice: 500, ageMin: 60, ageMax: 71 }) }),
    );
    expect(res.intent?.labels).toEqual(['Under ₹500', 'Age 5 years']);
  });

  it('logs the search even when served from cache, and never logs junk', async () => {
    const { svc, analytics } = serviceWith(() => ({ ids: ['a'], total: 1 }), [['car', 9]]);
    await svc.search('car', {}, 20, 0, opts);
    await svc.search('car', {}, 20, 0, opts);
    await new Promise((r) => setTimeout(r, 0));
    expect(analytics.trackSearch).toHaveBeenCalledTimes(2);
    await svc.search('{search_term_string}', {}, 20, 0, opts);
    await svc.search('R', {}, 20, 0, opts);
    expect(analytics.trackSearch).toHaveBeenCalledTimes(2);
  });

  it('does not log searches made by internal callers (AI gift finder)', async () => {
    const { svc, analytics } = serviceWith(() => ({ ids: ['a'], total: 1 }), [['car', 9]]);
    await svc.search('car', { maxPrice: 500 }, 12);
    expect(analytics.trackSearch).not.toHaveBeenCalled();
  });

  it('does not cache a degraded (fallback) answer', async () => {
    const { svc, cache } = serviceWith(() => ({ ids: ['a'], total: 1, degraded: true }), [['car', 9]]);
    const res = await svc.search('car', {}, 20, 0, opts);
    expect(res.degraded).toBe(true);
    expect(cache.set).not.toHaveBeenCalledWith('results', expect.anything(), expect.anything());
  });

  it('clamps page size and offset', async () => {
    const { svc, retrieval } = serviceWith(() => ({ ids: [], total: 0 }), [['car', 9]]);
    await svc.search('car', {}, 5000, 999_999, opts);
    expect(retrieval.retrieve).toHaveBeenCalledWith(expect.objectContaining({ limit: 48, offset: 1950 }));
  });

  it('reports pagination', async () => {
    const { svc } = serviceWith(() => ({ ids: ['a'], total: 50 }), [['car', 9]]);
    const res = await svc.search('car', {}, 24, 24, opts);
    expect(res).toMatchObject({ page: 2, pageSize: 24, totalPages: 3 });
  });
});
