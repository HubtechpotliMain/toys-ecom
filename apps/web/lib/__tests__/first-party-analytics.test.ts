import { beforeEach, describe, expect, it } from 'vitest';
import {
  createEventQueue,
  MAX_BATCH,
  MIN_FLUSH_INTERVAL_MS,
  sanitizeProperties,
  type QueuedEvent,
} from '../analytics/first-party';
import { resetSessionMemory, SESSION_IDLE_MS, touchSession } from '../analytics/session';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    data,
  };
}

describe('visit session', () => {
  beforeEach(() => resetSessionMemory());

  it('creates one id and keeps it while the visitor is active', () => {
    const storage = memoryStorage();
    const first = touchSession(1_000, storage);
    expect(first.isNew).toBe(true);
    expect(first.id.length).toBeGreaterThan(8);
    const later = touchSession(1_000 + SESSION_IDLE_MS, storage);
    expect(later).toEqual({ id: first.id, isNew: false });
  });

  it('starts a new visit after 30 idle minutes', () => {
    const storage = memoryStorage();
    const first = touchSession(1_000, storage);
    const next = touchSession(1_000 + SESSION_IDLE_MS + 1, storage);
    expect(next.isNew).toBe(true);
    expect(next.id).not.toBe(first.id);
  });

  it('measures idleness from the last activity, not from the start', () => {
    const storage = memoryStorage();
    const first = touchSession(0, storage);
    touchSession(SESSION_IDLE_MS - 1, storage);
    expect(touchSession(2 * SESSION_IDLE_MS - 2, storage).id).toBe(first.id);
  });

  it('survives storage that throws or holds rubbish', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    const a = touchSession(1_000, broken);
    expect(a.isNew).toBe(true);
    // Falls back to memory, so the page still has one id.
    expect(touchSession(2_000, broken)).toEqual({ id: a.id, isNew: false });

    resetSessionMemory();
    const rubbish = memoryStorage({ kj_session_v1: '{not json' });
    expect(touchSession(1_000, rubbish).isNew).toBe(true);
  });

  it('works with no storage at all', () => {
    const a = touchSession(1_000, null);
    expect(touchSession(2_000, null).id).toBe(a.id);
  });
});

describe('what an event may carry', () => {
  const P1 = '11111111-1111-4111-8111-111111111111';
  const P2 = '22222222-2222-4222-8222-222222222222';
  const S1 = '33333333-3333-4333-8333-333333333333';

  it('keeps ids, positions and counts', () => {
    expect(
      sanitizeProperties({ surface: 'plp', listId: 'remote-control-rc', position: 7.9, productId: P1, productIds: [P1, P2], searchId: S1, page: 2, count: 24, total: 312, kind: 'shop_by_age' }),
    ).toEqual({ surface: 'plp', listId: 'remote-control-rc', position: 7, productId: P1, productIds: [P1, P2], searchId: S1, page: 2, count: 24, total: 312, kind: 'shop_by_age' });
  });

  it('drops anything that could be personal or free text', () => {
    expect(
      sanitizeProperties({
        query: 'gift for my son',
        url: 'https://x.test/search?q=secret',
        email: 'a@b.co',
        phone: '9911475599',
        surface: 'search results page',
        listId: 'गाड़ी',
        kind: 'a@b.co',
        productId: '<script>',
        position: Number.NaN,
        productIds: [P1, 'has space', '', P2, 'lego'],
      } as never),
    ).toEqual({ productIds: [P1, P2] });
    expect(sanitizeProperties(undefined)).toEqual({});
  });

  it('gives each text property one shape, so a typed word or a number cannot ride along', () => {
    // A word a shopper might have typed, a phone number and an order number, in every text slot.
    for (const sneaky of ['lego', '9876543210', 'ORD-20261126-0007', 'Gift For Son', '+91-98765-43210']) {
      expect(sanitizeProperties({ kind: sneaky, surface: sneaky, productId: sneaky, searchId: sneaky, productIds: [sneaky] }), sneaky).toEqual({});
    }
    // listId is a slug: a number alone, capitals, spaces and dots are not.
    for (const notASlug of ['9876543210', '2026-11-26', 'Remote Control', 'a.b', 'ORD-20261126', '']) {
      expect(sanitizeProperties({ listId: notASlug }), notASlug).toEqual({});
    }
    expect(sanitizeProperties({ listId: 'trending' })).toEqual({ listId: 'trending' });
    expect(sanitizeProperties({ listId: '1-24-diecast' })).toEqual({ listId: '1-24-diecast' });
  });

  it('keeps numbers small, whole and only where a number belongs', () => {
    expect(sanitizeProperties({ position: -1, count: 9_876_543_210, total: 12.7, page: 3 })).toEqual({ total: 12, page: 3 });
    expect(sanitizeProperties({ productId: 9876543210, surface: 5 } as never)).toEqual({});
  });

  it('caps a list of ids', () => {
    const ids = Array.from({ length: 80 }, (_, i) => `${String(i).padStart(8, '0')}-1111-4111-8111-111111111111`);
    expect((sanitizeProperties({ productIds: ids }).productIds as string[]).length).toBe(48);
  });
});

describe('event queue', () => {
  function harness(start = 100_000) {
    let t = start;
    const sent: Array<{ events: QueuedEvent[]; final: boolean }> = [];
    const timers: Array<{ fn: () => void; delay: number }> = [];
    let sessionNew = true;
    const queue = createEventQueue({
      send: (events, final) => void sent.push({ events, final }),
      schedule: (fn, delay) => void timers.push({ fn, delay }),
      now: () => t,
      session: () => {
        const s = { id: 'sess-1', isNew: sessionNew };
        sessionNew = false;
        return s;
      },
    });
    return {
      queue,
      sent,
      timers,
      advance: (ms: number) => void (t += ms),
      runTimers: () => {
        const due = timers.splice(0);
        for (const timer of due) timer.fn();
      },
    };
  }

  it('sends nothing until the scheduled flush, then one batch', () => {
    const h = harness();
    h.queue.track('list.click', { surface: 'plp', productId: 'p1', position: 3 });
    h.queue.track('list.click', { surface: 'plp', productId: 'p2', position: 4 });
    expect(h.sent).toEqual([]);
    expect(h.timers.length).toBe(1);
    h.runTimers();
    expect(h.sent.length).toBe(1);
    expect(h.sent[0]!.final).toBe(false);
    expect(h.sent[0]!.events.map((e) => e.eventName)).toEqual(['session.started', 'list.click', 'list.click']);
  });

  it('opens the visit once, before the first real event', () => {
    const h = harness();
    h.queue.track('checkout.started', { surface: 'checkout' });
    h.queue.track('nav.back_restore', { surface: 'plp', count: 80 });
    h.runTimers();
    const names = h.sent[0]!.events.map((e) => e.eventName);
    expect(names.filter((n) => n === 'session.started').length).toBe(1);
    expect(names[0]).toBe('session.started');
    expect(h.sent[0]!.events.every((e) => e.sessionId === 'sess-1')).toBe(true);
  });

  it('never flushes more often than every five seconds', () => {
    const h = harness();
    h.queue.track('list.click', { productId: 'p1' });
    h.runTimers();
    expect(h.sent.length).toBe(1);

    h.advance(1_000);
    h.queue.track('list.click', { productId: 'p2' });
    expect(h.timers[0]!.delay).toBe(MIN_FLUSH_INTERVAL_MS - 1_000);
    // A timer that fires early re-arms instead of sending.
    h.runTimers();
    expect(h.sent.length).toBe(1);
    h.advance(MIN_FLUSH_INTERVAL_MS);
    h.runTimers();
    expect(h.sent.length).toBe(2);
  });

  it('sends everything at once when the page is going away', () => {
    const h = harness();
    for (let i = 0; i < MAX_BATCH + 20; i++) h.queue.track('list.click', { productId: `p${i}` });
    h.queue.flush(true);
    expect(h.sent.every((s) => s.final)).toBe(true);
    expect(h.sent.map((s) => s.events.length)).toEqual([MAX_BATCH, 21]);
    expect(h.queue.pending()).toBe(0);
  });

  it('keeps each request within what the API accepts', () => {
    const h = harness();
    for (let i = 0; i < MAX_BATCH * 2; i++) h.queue.track('list.click', { productId: `p${i}` });
    h.runTimers();
    expect(h.sent[0]!.events.length).toBe(MAX_BATCH);
    expect(h.queue.pending()).toBe(MAX_BATCH + 1);
  });

  it('drops the oldest events rather than growing without bound', () => {
    const h = harness();
    for (let i = 0; i < 500; i++) h.queue.track('list.click', { productId: `p${i}` });
    expect(h.queue.pending()).toBe(200);
  });

  it('sends exactly what the API accepts: no idempotency key, an ISO timestamp', () => {
    const h = harness();
    h.queue.track('list.click', { surface: 'plp', position: 2 });
    h.queue.flush(true);
    const event = h.sent[0]!.events.find((e) => e.eventName === 'list.click')!;
    // The API's idempotency check reads a table that does not exist in production.
    expect(Object.keys(event).sort()).toEqual(['eventName', 'occurredAt', 'properties', 'sessionId']);
    expect(event.occurredAt).toBe(new Date(100_000).toISOString());
    expect(event.properties).toEqual({ surface: 'plp', position: 2 });
  });

  it('retries once when the request never left (offline), and not at all after that', async () => {
    let t = 0;
    let attempts = 0;
    const timers: Array<() => void> = [];
    const queue = createEventQueue({
      send: () => {
        attempts += 1;
        return Promise.reject(new Error('offline'));
      },
      schedule: (fn) => void timers.push(fn),
      now: () => (t += 10_000),
      session: () => ({ id: 's', isNew: false }),
    });
    queue.track('list.click', { surface: 'plp', position: 1 });
    timers.shift()!();
    await Promise.resolve();
    await Promise.resolve();
    expect(attempts).toBe(1);
    expect(queue.pending()).toBe(1);
    timers.shift()!();
    await Promise.resolve();
    await Promise.resolve();
    expect(attempts).toBe(2);
    // Second failure: dropped, no third try, nothing left to grow.
    expect(queue.pending()).toBe(0);
    expect(timers.length).toBe(0);
  });

  it('does not retry when the server answered, even with an error', async () => {
    let t = 0;
    let attempts = 0;
    const timers: Array<() => void> = [];
    const queue = createEventQueue({
      send: () => {
        attempts += 1;
        return Promise.resolve({ status: 500 });
      },
      schedule: (fn) => void timers.push(fn),
      now: () => (t += 10_000),
      session: () => ({ id: 's', isNew: false }),
    });
    queue.track('list.click', { surface: 'plp', position: 1 });
    timers.shift()!();
    await Promise.resolve();
    expect(attempts).toBe(1);
    expect(queue.pending()).toBe(0);
  });

  it('ignores an event name that is not on the list, and survives a failing transport', () => {
    let t = 0;
    const failing = createEventQueue({
      send: () => Promise.reject(new Error('offline')),
      schedule: (fn) => fn(),
      now: () => (t += 10_000),
      session: () => ({ id: 's', isNew: false }),
    });
    expect(() => failing.track('list.click', { productId: 'p1' })).not.toThrow();
    failing.track('made.up' as never, {});
    expect(failing.pending()).toBe(0);

    const throwing = createEventQueue({
      send: () => {
        throw new Error('boom');
      },
      schedule: (fn) => fn(),
      now: () => (t += 10_000),
      session: () => ({ id: 's', isNew: false }),
    });
    expect(() => throwing.track('list.click', { productId: 'p1' })).not.toThrow();
  });
});
