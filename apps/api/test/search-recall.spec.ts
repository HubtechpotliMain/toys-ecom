import { describe, expect, it, vi } from 'vitest';
import { SearchService } from '../src/modules/search/search.service';
import { SpellCorrector } from '../src/modules/search/text/spell-corrector';
import { buildTaxonomyIndex } from '../src/modules/search/engines/search-vocabulary.service';

// The same hand-wired service as search-engine.spec.ts: a scripted engine, a real spelling corrector.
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
describe('SearchService with Hindi script', () => {
  const on = { source: 'web', hinglishV2: true };
  const off = { source: 'web', hinglishV2: false };
  const carsOnly: Retrieve = (r) => (r.text === 'car' ? { ids: ['c1', 'c2'], total: 2 } : { ids: [], total: 0 });

  it('searches the catalogue word and reports what it understood', async () => {
    const { svc, retrieval, analytics } = serviceWith(carsOnly, [['car', 50]]);
    const res = await svc.search('गाड़ी', {}, 20, 0, on);
    expect(retrieval.retrieve).toHaveBeenCalledWith(expect.objectContaining({ text: 'car' }));
    expect(res.total).toBe(2);
    expect(res.query).toBe('गाड़ी');
    expect(res.effectiveQuery).toBe('car');
    expect(res.understood).toEqual({ from: 'गाड़ी', as: 'car' });
    // Analytics keeps what the shopper typed, so Hindi demand is visible.
    expect(analytics.trackSearch).toHaveBeenCalledWith(expect.objectContaining({ query: 'गाड़ी', resultCount: 2 }));
  });

  it('with the pipeline off, gives an honest zero and still logs the original text', async () => {
    const { svc, retrieval, analytics } = serviceWith(carsOnly, [['car', 50]]);
    const res = await svc.search('गाड़ी', {}, 20, 0, off);
    expect(retrieval.retrieve).not.toHaveBeenCalledWith(expect.objectContaining({ text: 'car' }));
    expect(res.total).toBe(0);
    expect(res.understood).toBeNull();
    expect(analytics.trackSearch).toHaveBeenCalledWith(expect.objectContaining({ query: 'गाड़ी', resultCount: 0 }));
  });

  it('never serves one variant from the other variant’s cache', async () => {
    const { svc } = serviceWith(carsOnly, [['car', 50]]);
    expect((await svc.search('गाड़ी', {}, 20, 0, off)).total).toBe(0);
    expect((await svc.search('गाड़ी', {}, 20, 0, on)).total).toBe(2);
    expect((await svc.search('गाड़ी', {}, 20, 0, off)).total).toBe(0);
  });

  it('blocks an adult term typed in Hindi script, without asking the engine', async () => {
    const { svc, retrieval } = serviceWith(() => ({ ids: ['x'], total: 1 }), [['car', 50]]);
    const res = await svc.search('सेक्स टॉय', {}, 20, 0, on);
    expect(res.total).toBe(0);
    expect(res.products).toEqual([]);
    expect(retrieval.retrieve).not.toHaveBeenCalled();
  });

  it('treats signs that read as nothing as junk instead of returning the whole catalogue', async () => {
    const { svc, retrieval, analytics } = serviceWith(() => ({ ids: ['x'], total: 768 }), [['car', 50]]);
    const res = await svc.search('ॐॐ', {}, 20, 0, on);
    expect(res.total).toBe(0);
    expect(retrieval.retrieve).not.toHaveBeenCalled();
    expect(analytics.trackSearch).not.toHaveBeenCalled();
  });

  it('offers, but never applies, a correction to a word it only transliterated', async () => {
    // पतीला is not in the dictionary; its transliteration "patila" is one edit from "patola".
    const patolaOnly: Retrieve = (r) => (r.text === 'patola' ? { ids: ['p'], total: 1 } : { ids: [], total: 0 });
    const { svc } = serviceWith(patolaOnly, [['patola', 80]]);
    const res = await svc.search('पतीला', {}, 20, 0, on);
    expect(res.total).toBe(0);
    expect(res.correction?.mode).toBe('suggest');
  });

  it('still auto-corrects a Latin typo in a mixed query', async () => {
    const { svc } = serviceWith((r) => (r.text === 'puzzle car' ? { ids: ['a'], total: 1 } : { ids: [], total: 0 }), [
      ['puzzle', 40],
      ['car', 50],
    ]);
    const res = await svc.search('puzle गाड़ी', {}, 20, 0, on);
    expect(res.correction).toEqual({ mode: 'auto', original: 'puzle गाड़ी', corrected: 'puzzle car' });
    expect(res.total).toBe(1);
  });

  it('leaves a Latin query untouched by the Hindi pipeline, on or off', async () => {
    const a = serviceWith(carsOnly, [['car', 50]]);
    const b = serviceWith(carsOnly, [['car', 50]]);
    const withOn = await a.svc.search('car', {}, 20, 0, on);
    const withOff = await b.svc.search('car', {}, 20, 0, off);
    // Apart from the timing and the per-request id, the two answers are the same.
    expect({ ...withOn, latencyMs: 0, searchId: '' }).toEqual({ ...withOff, latencyMs: 0, searchId: '' });
    expect(withOn.understood).toBeNull();
  });
});

describe('SearchService recall cascade', () => {
  const on = { source: 'web', hinglishV2: true };
  const off = { source: 'web', hinglishV2: false };
  const none = { ids: [], total: 0 };
  const strategies = (retrieval: { retrieve: { mock: { calls: unknown[][] } } }) =>
    retrieval.retrieve.mock.calls.map(([r]) => `${(r as { matchingStrategy?: string }).matchingStrategy}:${(r as { text: string }).text}`);

  it('with the pipeline off, page 2 of a partial match is page 2 of the same partial match (it used to be empty)', async () => {
    // Nothing has both words; 60 products have the first one.
    const partial: Retrieve = (r) => (r.matchingStrategy === 'last' ? { ids: r.offset === 0 ? ['a1', 'a2'] : ['b1', 'b2'], total: 60 } : none);
    const first = await serviceWith(partial, [['bandook', 4]]).svc.search('bandook xyzzy', {}, 2, 0, off);
    const second = await serviceWith(partial, [['bandook', 4]]).svc.search('bandook xyzzy', {}, 2, 2, off);
    expect(first).toMatchObject({ total: 60, relaxed: true });
    expect(second).toMatchObject({ total: 60, relaxed: true, page: 2 });
    expect(second.products.map((p: { id: string }) => p.id)).toEqual(['b1', 'b2']);
  });

  it('drops the word the catalogue does not know, not the last one', async () => {
    // The word the catalogue does not know ("xyzzy") is dropped; "last" would have dropped "bandook" instead.
    const { svc, retrieval } = serviceWith((r) => (r.matchingStrategy === 'frequency' && r.text === 'bandook' ? { ids: ['g1', 'g2'], total: 9 } : none), [
      ['bandook', 4],
    ]);
    const res = await svc.search('xyzzy ke liye bandook', {}, 20, 0, on);
    expect(res.total).toBe(9);
    expect(res.relaxed).toBe(true);
    expect(res.correction).toBeNull();
    expect(strategies(retrieval)).not.toContain('last:xyzzy bandook');
  });

  it('drops a bare number before a product word', async () => {
    const { svc, retrieval } = serviceWith((r) => (r.text === 'stem' ? { ids: ['s1'], total: 11 } : none), [
      ['stem', 11],
      ['12', 4],
    ]);
    const res = await svc.search('stem toys 12', {}, 20, 0, on);
    expect(res.total).toBe(11);
    expect(res.relaxed).toBe(true);
    expect(strategies(retrieval)).toContain('frequency:stem');
  });

  it('still relaxes when every word is known but no product has them all', async () => {
    const { svc, retrieval } = serviceWith((r) => (r.matchingStrategy === 'frequency' ? { ids: ['k'], total: 5 } : none), [
      ['steel', 1],
      ['kitchen', 5],
    ]);
    const res = await svc.search('steel kitchen', {}, 20, 0, on);
    expect(res.relaxed).toBe(true);
    expect(strategies(retrieval)).toContain('frequency:steel kitchen');
  });

  it('labels a word-level partial match as such, and an exact match as neither', async () => {
    const partial = serviceWith((r) => (r.matchingStrategy === 'frequency' ? { ids: ['k'], total: 5 } : none), [['steel', 1], ['kitchen', 5]]);
    expect((await partial.svc.search('steel kitchen', {}, 20, 0, on)).relaxedBy).toBe('words');
    const exact = serviceWith(() => ({ ids: ['k'], total: 5 }), [['kitchen', 5]]);
    const res = await exact.svc.search('kitchen', {}, 20, 0, on);
    expect(res.relaxed).toBe(false);
    expect(res.relaxedBy).toBeNull();
  });

  it('never recovers products for an adult-intent word written as one word', async () => {
    for (const q of ['sextoy doll', 'sexdoll', 'porno car', 'sextoys for kids']) {
      const { svc, retrieval } = serviceWith(() => ({ ids: ['d'], total: 55 }), [['doll', 55], ['car', 90]]);
      const res = await svc.search(q, {}, 20, 0, on);
      expect(res.total, q).toBe(0);
      expect(res.products, q).toEqual([]);
      expect(retrieval.retrieve, q).not.toHaveBeenCalled();
    }
    // Place names that merely contain the letters are not caught.
    const { svc, retrieval } = serviceWith(() => ({ ids: ['d'], total: 1 }), [['doll', 55]]);
    await svc.search('sussex doll', {}, 20, 0, on);
    expect(retrieval.retrieve).toHaveBeenCalled();
  });

  it('keeps the old "last" relaxed pass, untouched, while the rollout flag is off', async () => {
    const { svc, retrieval } = serviceWith((r) => (r.matchingStrategy === 'last' ? { ids: ['x'], total: 1 } : none), [['kitchen', 5]]);
    const res = await svc.search('steel kitchen', {}, 20, 0, off);
    expect(res.relaxed).toBe(true);
    expect(strategies(retrieval)).toContain('last:steel kitchen');
    expect(strategies(retrieval).some((s) => s.startsWith('frequency'))).toBe(false);
  });

  it('relaxes on the corrected spelling when the typed one finds nothing: tedy ber', async () => {
    const { svc } = serviceWith((r) => (r.matchingStrategy === 'frequency' && r.text === 'teddy' ? { ids: ['t1'], total: 14 } : none), [
      ['teddy', 30],
    ]);
    const res = await svc.search('tedy ber', {}, 20, 0, on);
    expect(res.total).toBe(14);
    expect(res.relaxed).toBe(true);
    // The shopper is told which spelling the results are for, and can go back.
    expect(res.correction).toEqual({ mode: 'auto', original: 'tedy ber', corrected: 'teddy ber' });
    expect(res.effectiveQuery).toBe('teddy ber');
  });

  it('does not relax on a correction when the shopper asked for the exact words', async () => {
    const { svc } = serviceWith((r) => (r.matchingStrategy === 'frequency' && r.text === 'teddy' ? { ids: ['t1'], total: 14 } : none), [
      ['teddy', 30],
    ]);
    const res = await svc.search('tedy ber', {}, 20, 0, { ...on, exact: true });
    expect(res.total).toBe(0);
    expect(res.correction).toBeNull();
  });

  it('never applies a correction to a transliterated guess, even to avoid a dead end', async () => {
    // पतीला बड़ा -> "patila bada"; "patola" is one edit away and would find something.
    const { svc } = serviceWith((r) => (r.text.includes('patola') ? { ids: ['p'], total: 3 } : none), [['patola', 80]]);
    const res = await svc.search('पतीला नया', {}, 20, 0, on);
    expect(res.correction?.mode).not.toBe('auto');
    expect(res.products).toEqual([]);
  });

  it('falls back to the filters it understood when the remaining word matches nothing', async () => {
    const { svc } = serviceWith((r) => (r.text === '' && r.filters?.ageMin === 60 ? { ids: ['a', 'b'], total: 300 } : none), [['car', 50]]);
    const res = await svc.search('5 saal ke bacche ke liye zzzqq', {}, 20, 0, on);
    expect(res.total).toBe(300);
    expect(res.relaxed).toBe(true);
    // Said plainly: none of the words matched, these fit the age only.
    expect(res.relaxedBy).toBe('filters');
    expect(res.effectiveQuery).toBe('');
    expect(res.intent?.labels).toEqual(['Age 5 years']);
  });

  it('on the Postgres fallback, searches the words the catalogue knows', async () => {
    const { svc, retrieval } = serviceWith(
      (r) => ({ engine: 'database', ...(r.text === 'bandook' ? { ids: ['g'], total: 4 } : none) }),
      [['bandook', 4]],
    );
    const res = await svc.search('xyzzy ke liye bandook', {}, 20, 0, on);
    expect(res.total).toBe(4);
    expect(res.relaxed).toBe(true);
    // Postgres ignores the strategy; what matters is that only the known word is searched.
    expect(strategies(retrieval)).toContain('frequency:bandook');
  });

  it('gives an honest zero, after a bounded number of tries, when nothing can be recovered', async () => {
    const { svc, retrieval } = serviceWith(() => none, [['teddy', 30]]);
    const res = await svc.search('tedy ber under 500', {}, 20, 0, on);
    expect(res.total).toBe(0);
    expect(res.relaxed).toBe(false);
    // The typed and the suggested spelling (each with one prefix retry), then at most three recovery tries.
    expect(retrieval.retrieve.mock.calls.length).toBeLessThanOrEqual(8) /* 7 tries + one whole-catalogue category count, cached for 10 minutes after the first */;
  });

  it('does not relax a single word, a not-stocked brand, or a query that already has a suggestion', async () => {
    const single = serviceWith(() => none, [['car', 50]]);
    await single.svc.search('zzzqq', {}, 20, 0, on);
    expect(strategies(single.retrieval).some((s) => s.startsWith('frequency'))).toBe(false);

    const brand = serviceWith(() => none, [['hot', 2], ['wheels', 2]]);
    const res = await brand.svc.search('hot wheels', {}, 20, 0, on);
    expect(res.related).toContain('die cast car');
    expect(strategies(brand.retrieval).some((s) => s.startsWith('frequency'))).toBe(false);

    const suggested = serviceWith((r) => (r.text === 'doll house' ? { ids: ['d'], total: 2 } : none), [['doll', 30], ['house', 9]]);
    const withSuggestion = await suggested.svc.search('dool house', {}, 20, 0, on);
    expect(withSuggestion.correction?.mode).toBe('suggest');
    expect(strategies(suggested.retrieval).some((s) => s.startsWith('frequency'))).toBe(false);
  });

  it('keeps a relaxed answer relaxed on the next page', async () => {
    const { svc } = serviceWith((r) => (r.matchingStrategy === 'frequency' ? { ids: ['p25'], total: 30 } : none), [['bandook', 4]]);
    const page2 = await svc.search('xyzzy ke liye bandook', {}, 24, 24, on);
    expect(page2.total).toBe(30);
    expect(page2.relaxed).toBe(true);
    expect(page2.page).toBe(2);
  });
});
