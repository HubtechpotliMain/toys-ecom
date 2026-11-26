import { describe, expect, it, vi } from 'vitest';
import { ANALYTICS_EVENT_CATALOG } from '../src/modules/analytics/analytics.constants';
import { AnalyticsController } from '../src/modules/analytics/analytics.controller';
import { EventProcessorService } from '../src/modules/analytics/engines/event-processor.service';
import { DISCOVERY_EVENTS, sanitizeDiscoveryProperties } from '../src/modules/analytics/discovery-events';
import { isSensitiveQuery, SearchAnalyticsService } from '../src/modules/search/engines/search-analytics.service';
import { buildTaxonomyIndex } from '../src/modules/search/engines/search-vocabulary.service';
import { SearchService } from '../src/modules/search/search.service';
import { SpellCorrector } from '../src/modules/search/text/spell-corrector';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function searchService() {
  const corrector = new SpellCorrector([{ word: 'car', weight: 50 }], []);
  const store = new Map<string, unknown>();
  const cache = {
    get: vi.fn(async (_t: string, k: string) => store.get(k) ?? null),
    set: vi.fn(async (_t: string, k: string, v: unknown) => void store.set(k, v)),
    invalidateAllSearch: vi.fn(),
  };
  const retrieval = {
    retrieve: vi.fn(async () => ({
      ids: ['a', 'b'],
      total: 60,
      engine: 'meilisearch',
      degraded: false,
      processingTimeMs: 1,
      categoryCounts: {},
      brandCounts: {},
    })),
  };
  const analytics = { trackSearch: vi.fn(async () => undefined) };
  const cxEvents = { emit: vi.fn() };
  const catalog = {
    listProducts: vi.fn(async ({ productIds }: { productIds: string[] }) => productIds.map((id) => ({ id }))),
    mapToSearchViews: vi.fn(async (rows: Array<{ id: string }>) => rows.map((r) => ({ id: r.id, name: `P ${r.id}` }))),
    findAgeDimension: vi.fn(async () => []),
    listBrands: vi.fn(async () => []),
  };
  const vocabulary = {
    getCorrector: vi.fn(async () => corrector),
    taxonomy: vi.fn(async () => buildTaxonomyIndex([], [])),
    popularQueries: vi.fn(async () => []),
  };
  const svc = new SearchService(
    { enabled: true, search: vi.fn(async () => ({ hits: [] })) } as never,
    {} as never,
    analytics as never,
    cache as never,
    { listRules: vi.fn(async () => []), applyRules: (_q: string, ids: string[]) => ids } as never,
    {} as never,
    catalog as never,
    retrieval as never,
    vocabulary as never,
    cxEvents as never,
  );
  return { svc, analytics, cache, store, cxEvents };
}

const shopper = { source: 'web', guestId: 'guest_abc' };

describe('a search is counted once', () => {
  it('logs the first page and returns an id for it', async () => {
    const { svc, analytics } = searchService();
    const res = await svc.search('car', {}, 24, 0, shopper);
    expect(res.searchId).toMatch(UUID);
    expect(analytics.trackSearch).toHaveBeenCalledTimes(1);
    expect(analytics.trackSearch).toHaveBeenCalledWith(expect.objectContaining({ id: res.searchId, query: 'car', guestId: 'guest_abc' }));
  });

  it('does not count page 2, a later batch, as another search', async () => {
    const { svc, analytics } = searchService();
    await svc.search('car', {}, 24, 0, shopper);
    const page2 = await svc.search('car', {}, 24, 24, shopper);
    const page3 = await svc.search('car', {}, 24, 48, shopper);
    expect(analytics.trackSearch).toHaveBeenCalledTimes(1);
    expect(page2.searchId).toBeUndefined();
    expect(page3.searchId).toBeUndefined();
    expect(page2.page).toBe(2);
  });

  it('gives every request its own id, even when the answer comes from the cache', async () => {
    const { svc, analytics, store } = searchService();
    const first = await svc.search('car', {}, 24, 0, shopper);
    const second = await svc.search('car', {}, 24, 0, shopper);
    expect(second.searchId).toMatch(UUID);
    expect(second.searchId).not.toBe(first.searchId);
    // Both were real searches by a shopper.
    expect(analytics.trackSearch).toHaveBeenCalledTimes(2);
    // The id belongs to a request; it is never stored with the cached answer.
    for (const cached of store.values()) expect((cached as { searchId?: string }).searchId).toBeUndefined();
  });

  it('gives internal callers no id and logs nothing', async () => {
    const { svc, analytics } = searchService();
    const res = await svc.search('car', {}, 12);
    expect((res as { searchId?: string }).searchId).toBeUndefined();
    expect(analytics.trackSearch).not.toHaveBeenCalled();
  });

  it('never logs a phone number, an email or an order number, in any table', async () => {
    for (const text of ['9911475599', 'someone@example.com', 'ORD-20261126', '+91 99114 75599']) {
      const { svc, analytics, cxEvents } = searchService();
      const res = await svc.search(text, {}, 24, 0, shopper);
      expect((res as { searchId?: string }).searchId).toBeUndefined();
      expect(analytics.trackSearch).not.toHaveBeenCalled();
      expect(cxEvents.emit).not.toHaveBeenCalled();
    }
  });

  it('refers to the search by id in the visitor event too', async () => {
    const { svc, cxEvents } = searchService();
    const res = await svc.search('car', {}, 24, 0, shopper);
    expect(cxEvents.emit).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: 'search.performed', guestId: 'guest_abc', payload: expect.objectContaining({ searchId: res.searchId }) }),
    );
  });
});

describe('search log and daily count', () => {
  function analyticsService() {
    const repo = { logDailySearch: vi.fn(async () => undefined), insertLog: vi.fn(async () => undefined), logClick: vi.fn(async () => undefined) };
    const events = { emit: vi.fn() };
    return { svc: new SearchAnalyticsService(repo as never, events as never), repo, events };
  }

  it('writes one log row under the given id and one daily count', async () => {
    const { svc, repo, events } = analyticsService();
    await svc.trackSearch({ id: '11111111-1111-4111-8111-111111111111', query: 'RC Car', resultCount: 7, guestId: 'guest_abc', source: 'web' });
    expect(repo.logDailySearch).toHaveBeenCalledTimes(1);
    expect(repo.insertLog).toHaveBeenCalledWith(
      expect.objectContaining({ id: '11111111-1111-4111-8111-111111111111', query: 'RC Car', resultCount: 7, sessionId: 'guest_abc' }),
    );
    expect(events.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        eventName: 'search.performed',
        anonymousId: 'guest_abc',
        properties: expect.objectContaining({ searchId: '11111111-1111-4111-8111-111111111111' }),
      }),
    );
  });

  it('prefers a browser session over the guest id for the visitor column, and lets the database pick an id when none is given', async () => {
    const { svc, repo } = analyticsService();
    await svc.trackSearch({ query: 'doll', resultCount: 1, guestId: 'guest_abc', sessionId: 'sess-1' });
    const row = repo.insertLog.mock.calls[0]![0] as Record<string, unknown>;
    expect(row.sessionId).toBe('sess-1');
    expect('id' in row).toBe(false);
  });

  it('stores a Hindi-script query as typed', async () => {
    const { svc, repo } = analyticsService();
    await svc.trackSearch({ query: 'गाड़ी', resultCount: 0 });
    expect(repo.insertLog).toHaveBeenCalledWith(expect.objectContaining({ query: 'गाड़ी' }));
    expect(repo.logDailySearch).toHaveBeenCalledWith('गाड़ी', 0);
  });

  it('still refuses to store a phone number, an email or junk', async () => {
    const { svc, repo } = analyticsService();
    await svc.trackSearch({ query: '9911475599', resultCount: 0 });
    await svc.trackSearch({ query: 'someone@example.com', resultCount: 0 });
    await svc.trackSearch({ query: '{search_term_string}', resultCount: 0 });
    expect(repo.insertLog).not.toHaveBeenCalled();
    expect(repo.logDailySearch).not.toHaveBeenCalled();
  });
});

describe('the daily search table has one writer', () => {
  function processor(eventName: string) {
    const repo = {
      findEventById: vi.fn(async () => ({
        id: 'e1',
        eventName,
        processedAt: null,
        occurredAt: new Date('2026-11-26T10:00:00Z'),
        metadata: { query: 'car', resultCount: 0 },
        brandId: null,
      })),
      incrementFunnelStep: vi.fn(async () => undefined),
      incrementKpiDaily: vi.fn(async () => undefined),
      incrementProductDaily: vi.fn(async () => undefined),
      upsertSearchDaily: vi.fn(async () => undefined),
      markProcessed: vi.fn(async () => undefined),
      markEventProcessed: vi.fn(async () => undefined),
      markFailed: vi.fn(async () => undefined),
    };
    return { svc: new EventProcessorService(repo as never), repo };
  }

  it('the event processor no longer adds a second count for a search', async () => {
    const { svc, repo } = processor('search.performed');
    await svc.process('e1');
    expect(repo.upsertSearchDaily).not.toHaveBeenCalled();
    expect(repo.incrementKpiDaily).toHaveBeenCalledWith(expect.objectContaining({ metricKey: 'searches', delta: 1 }));
  });

  it('nor for a click', async () => {
    const { svc, repo } = processor('search.clicked');
    await svc.process('e1');
    expect(repo.upsertSearchDaily).not.toHaveBeenCalled();
  });
});

describe('first-party event intake', () => {
  it('accepts the discovery events the storefront sends', () => {
    for (const name of ['session.started', 'list.impression', 'list.click', 'nav.back_restore', 'search.viewed', 'search.recovery_click', 'checkout.started']) {
      expect(ANALYTICS_EVENT_CATALOG).toContain(name);
    }
  });

  function controller() {
    const gateway = {
      publish: vi.fn(async (e: unknown) => e),
      publishBatch: vi.fn(async (events: unknown[]) => events),
    };
    const deps = Array.from({ length: 12 }, () => ({}));
    deps[2] = gateway;
    const ctrl = new (AnalyticsController as unknown as new (...args: unknown[]) => AnalyticsController)(...deps);
    return { ctrl, gateway };
  }
  const event = { eventName: 'list.click', sessionId: 'sess-1', properties: { productId: 'p1', position: 3 } };

  it('takes the visitor from the guest header when the event names none', async () => {
    const { ctrl, gateway } = controller();
    await ctrl.trackBatch({ events: [event] } as never, undefined, 'web', 'guest_abc');
    expect(gateway.publishBatch).toHaveBeenCalledWith([expect.objectContaining({ anonymousId: 'guest_abc', sessionId: 'sess-1', sourceModule: 'web' })]);
  });

  it('never files an event under an account named in the request body', async () => {
    const { ctrl, gateway } = controller();
    const forged = { ...event, userId: '22222222-2222-4222-8222-222222222222' };
    await ctrl.trackBatch({ events: [forged] } as never, undefined, 'web', 'guest_abc');
    expect((gateway.publishBatch.mock.calls[0]![0] as Array<{ userId?: string }>)[0]!.userId).toBeUndefined();

    await ctrl.trackBatch({ events: [forged] } as never, { sub: '33333333-3333-4333-8333-333333333333' } as never, 'web', undefined);
    expect((gateway.publishBatch.mock.calls[1]![0] as Array<{ userId?: string }>)[0]!.userId).toBe('33333333-3333-4333-8333-333333333333');

    await ctrl.track(forged as never, undefined, 'web');
    expect((gateway.publish.mock.calls[0]![0] as { userId?: string }).userId).toBeUndefined();
  });
});

describe('sensitive text never reaches a log', () => {
  it.each([
    '9911475599',
    '9911475599 order',
    'order 9911475599 kahan hai',
    '98765-43210',
    '98765 43210',
    '+91-98765-43210',
    '+91 98765 43210',
    '(+91) 98765-43210',
    '09876543210',
    '९८७६५४३२१०',
    'someone@example.com',
    'mera email someone@example.com hai',
    'ORD-20261126',
  ])('%s', (text) => {
    expect(isSensitiveQuery(text)).toBe(true);
  });

  it.each(['rc car under 1000', '1:24 die cast car', 'puzzle 500 pieces', 'gift 500 rs', '5 saal ki gudiya', 'toys 2000 to 3000', 'car 360 stunt', '12345'])(
    'an ordinary query is not mistaken for one: %s',
    (text) => {
      expect(isSensitiveQuery(text)).toBe(false);
    },
  );

  it('a phone number with separators, a trailing word or Hindi digits is logged nowhere and gets no id', async () => {
    for (const text of ['98765-43210', '+91-98765-43210', '9911475599 order', '९८७६५४३२१०']) {
      const { svc, analytics, cxEvents } = searchService();
      const res = await svc.search(text, {}, 24, 0, shopper);
      expect((res as { searchId?: string }).searchId, text).toBeUndefined();
      expect(analytics.trackSearch, text).not.toHaveBeenCalled();
      expect(cxEvents.emit, text).not.toHaveBeenCalled();
    }
  });

  it('the click endpoint refuses them too', async () => {
    const repo = { logClick: vi.fn(async () => undefined) };
    const events = { emit: vi.fn() };
    const svc = new SearchAnalyticsService(repo as never, events as never);
    for (const text of ['98765-43210', '+91-98765-43210', 'someone@example.com']) {
      expect(await svc.trackEvent({ type: 'click', query: text, productId: 'p' })).toEqual({ tracked: false });
    }
    expect(events.emit).not.toHaveBeenCalled();
    expect(repo.logClick).not.toHaveBeenCalled();
  });
});

describe('what a discovery event may store', () => {
  const P = '11111111-1111-4111-8111-111111111111';
  const S = '33333333-3333-4333-8333-333333333333';

  it('keeps ids, positions and counts', () => {
    expect(
      sanitizeDiscoveryProperties({ surface: 'search', listId: 'remote-control-rc', productId: P, productIds: [P], searchId: S, position: 3.7, page: 2, count: 24, total: 312, kind: 'trending' }),
    ).toEqual({ surface: 'search', listId: 'remote-control-rc', productId: P, productIds: [P], searchId: S, position: 3, page: 2, count: 24, total: 312, kind: 'trending' });
  });

  it('drops free text, phone and order numbers, unknown keys and nested values, whoever sends them', () => {
    expect(
      sanitizeDiscoveryProperties({
        query: 'gift for my son',
        url: 'https://x.test/?q=secret',
        phone: '9876543210',
        kind: 'lego',
        surface: 'ORD-20261126-0007',
        listId: '9876543210',
        productId: 'gift for my son',
        searchId: '+91-98765-43210',
        productIds: ['lego', P, { id: P }],
        position: '3',
        count: -4,
        total: 9_876_543_210,
        nested: { query: 'secret' },
      }),
    ).toEqual({ productIds: [P] });
    expect(sanitizeDiscoveryProperties(null)).toEqual({});
    expect(sanitizeDiscoveryProperties('query')).toEqual({});
    expect(sanitizeDiscoveryProperties([{ query: 'x' }])).toEqual({});
  });

  it('is applied by the endpoint to discovery events, and leaves other events as they are', async () => {
    const gateway = { publish: vi.fn(async (e: unknown) => e), publishBatch: vi.fn(async (events: unknown[]) => events) };
    const deps = Array.from({ length: 12 }, () => ({}));
    deps[2] = gateway;
    const ctrl = new (AnalyticsController as unknown as new (...args: unknown[]) => AnalyticsController)(...deps);
    await ctrl.trackBatch(
      {
        events: [
          { eventName: 'list.click', properties: { productId: P, position: 2, query: 'gift for my son', phone: '9876543210' } },
          { eventName: 'banner.clicked', properties: { bannerId: 'b1', placement: 'home' } },
        ],
      } as never,
      undefined,
      'web',
      'guest_abc',
    );
    const stored = gateway.publishBatch.mock.calls[0]![0] as Array<{ properties: Record<string, unknown> }>;
    expect(stored[0]!.properties).toEqual({ productId: P, position: 2 });
    expect(stored[1]!.properties).toEqual({ bannerId: 'b1', placement: 'home' });

    await ctrl.track({ eventName: 'search.viewed', properties: { searchId: S, q: 'secret words' } } as never, undefined, 'web');
    expect((gateway.publish.mock.calls[0]![0] as { properties: unknown }).properties).toEqual({ searchId: S });
  });

  it('covers exactly the events the storefront sends', () => {
    for (const name of DISCOVERY_EVENTS) expect(ANALYTICS_EVENT_CATALOG).toContain(name);
  });
});
