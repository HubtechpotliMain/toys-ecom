import { analytics } from '../analytics';
import { kv } from '@/core/storage/mmkv';

interface Queued {
  eventName: string;
  properties: Record<string, unknown>;
  idempotencyKey: string;
  sessionId: string;
  anonymousId: string;
  sourceModule: string;
}

const QUEUE_KEY = 'kj.analytics.queue.v1';

describe('first-party analytics', () => {
  beforeEach(() => {
    kv.remove(QUEUE_KEY);
    // Drain anything a previous test left in memory.
    (analytics as unknown as { queue: Queued[] }).queue = [];
  });

  it('only forwards allow-listed properties — no emails, tokens or free-form PII', () => {
    analytics.track('login', { method: 'otp', email: 'a@b.c', token: 'secret', password: 'x', productId: 'p1', unknownField: 1 } as never);
    const [ev] = kv.getJson<Queued[]>(QUEUE_KEY) ?? [];
    expect(ev?.eventName).toBe('login');
    expect(ev?.properties).toEqual({ method: 'otp', productId: 'p1' });
    expect(JSON.stringify(ev)).not.toMatch(/a@b\.c|secret|password/);
  });

  it('truncates long strings and drops null/undefined values', () => {
    analytics.track('search', { query: 'x'.repeat(500), resultCount: undefined, reason: null } as never);
    const [ev] = kv.getJson<Queued[]>(QUEUE_KEY) ?? [];
    expect((ev?.properties['query'] as string).length).toBe(200);
    expect(ev?.properties).not.toHaveProperty('resultCount');
    expect(ev?.properties).not.toHaveProperty('reason');
  });

  it('stamps every event with an idempotency key, session and anonymous id and the platform source', () => {
    analytics.screen('home');
    const [ev] = kv.getJson<Queued[]>(QUEUE_KEY) ?? [];
    expect(ev?.eventName).toBe('screen_view');
    expect(ev?.properties['screen']).toBe('home');
    expect(ev?.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(ev?.sessionId).toMatch(/^[0-9a-f-]{36}$/);
    expect(ev?.anonymousId).toMatch(/^[0-9a-f-]{36}$/);
    expect(['ios', 'android']).toContain(ev?.sourceModule);
  });

  it('flushes as one batch and keeps the queue when the API is unreachable', async () => {
    analytics.track('app_open');
    analytics.track('add_to_cart', { variantId: 'v1', quantity: 1 });
    let posted: unknown = null;
    globalThis.fetch = jest.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    await analytics.flush();
    expect(kv.getJson<Queued[]>(QUEUE_KEY)?.length).toBe(2);

    globalThis.fetch = jest.fn(async (_url: string, init: RequestInit) => {
      posted = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ success: true, data: { accepted: 2 } }), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch;
    await analytics.flush();
    expect((posted as { events: unknown[] }).events).toHaveLength(2);
    expect(kv.getJson<Queued[]>(QUEUE_KEY)).toEqual([]);
  });
});
