/**
 * First-party product events: what the shop itself needs to know to tell
 * whether search and the product lists help people buy.
 *
 * Separate from `events.ts` (GA4 / Meta), which needs marketing consent.
 * These go only to our own API, carry no personal data, and are tied to a
 * visit (`session.ts`), not to a person.
 *
 * What may be sent is an allow-list, enforced here in code: ids, positions
 * and counts. Never the words a shopper typed, a URL, a name, a phone number
 * or an email. A search is referred to by the `searchId` the API returned.
 *
 * Cheap by design: events wait in memory and go out in one small request at
 * most every five seconds, when the browser is idle, and when the page is
 * hidden. Nothing here can block a tap or a render.
 */
import { touchSession } from './session';

export const FIRST_PARTY_EVENTS = [
  'session.started',
  'list.impression',
  'list.click',
  'checkout.started',
  'nav.back_restore',
  'search.viewed',
  'search.recovery_click',
] as const;
export type FirstPartyEventName = (typeof FIRST_PARTY_EVENTS)[number];

/** The only properties an event may carry. Anything else is dropped before sending. */
const ALLOWED_KEYS = new Set([
  'surface', // where: 'plp', 'search', 'home_feed', 'home_rail', 'checkout'
  'listId', // which list on that surface: a category slug, a rail name
  'position', // 1-based position in the list
  'productId',
  'productIds', // impressions: the products that became visible together
  'searchId', // the id the search API returned; never the query text
  'page', // which batch / page of a list
  'count', // how many items
  'total', // how many items the list has in all
  'kind', // a short label, e.g. which recovery block was tapped
]);

const MAX_IDS = 48;

/** Each text property has ONE shape it may take. Anything else is dropped, so typed words cannot ride along. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A catalogue slug or rail name: lower-case words joined by dashes, with at least one letter. */
const SLUG = /^(?=[a-z0-9_-]*[a-z])[a-z0-9]+(?:[-_][a-z0-9]+)*$/;
export const SURFACES = ['plp', 'search', 'home_feed', 'home_rail', 'pdp', 'cart', 'checkout'] as const;
export const KINDS = [
  'did_you_mean', 'category', 'shop_by_age', 'shop_by_budget', 'trending', 'gift_finder', 'assistant', 'related',
  'tile', 'retry', 'back_to_top',
] as const;
const TEXT_RULES: Record<string, (v: string) => boolean> = {
  surface: (v) => (SURFACES as readonly string[]).includes(v),
  kind: (v) => (KINDS as readonly string[]).includes(v),
  listId: (v) => v.length <= 64 && SLUG.test(v),
  productId: (v) => UUID.test(v),
  searchId: (v) => UUID.test(v),
};

export type EventProperties = Record<string, string | number | string[] | null | undefined>;

export interface QueuedEvent {
  eventName: FirstPartyEventName;
  sessionId: string;
  occurredAt: string;
  properties: Record<string, string | number | string[]>;
}

/**
 * Keep only allow-listed keys, each in the one shape it may take: a known
 * surface or kind, a slug, a product or search id, a small whole number.
 * Free text, phone numbers and order numbers have no shape that passes.
 */
export function sanitizeProperties(input: EventProperties | undefined): Record<string, string | number | string[]> {
  const out: Record<string, string | number | string[]> = {};
  if (!input) return out;
  for (const [key, value] of Object.entries(input)) {
    if (!ALLOWED_KEYS.has(key) || value == null) continue;
    if (typeof value === 'number') {
      if (Number.isFinite(value) && value >= 0 && value <= 100_000 && !(key in TEXT_RULES)) out[key] = Math.trunc(value);
    } else if (typeof value === 'string') {
      if (TEXT_RULES[key]?.(value)) out[key] = value;
    } else if (Array.isArray(value) && key === 'productIds') {
      const ids = value.filter((v): v is string => typeof v === 'string' && UUID.test(v)).slice(0, MAX_IDS);
      if (ids.length) out[key] = ids;
    }
  }
  return out;
}

export interface EventQueueOptions {
  /** Deliver one batch. `final` = the page is going away: use a transport that survives it. */
  send: (events: QueuedEvent[], final: boolean) => Promise<unknown> | void;
  /** Run a flush when the browser has a quiet moment. */
  schedule?: (fn: () => void, delayMs: number) => void;
  now?: () => number;
  session?: (now: number) => { id: string; isNew: boolean };
  minIntervalMs?: number;
  maxBatch?: number;
  maxQueued?: number;
}

export const MIN_FLUSH_INTERVAL_MS = 5_000;
/** The API accepts 50 events per request. */
export const MAX_BATCH = 50;
/** If the network is gone, old events are dropped rather than growing without bound. */
export const MAX_QUEUED = 200;

export function createEventQueue(options: EventQueueOptions) {
  const now = options.now ?? (() => Date.now());
  const session = options.session ?? ((t: number) => touchSession(t));
  const schedule = options.schedule ?? ((fn: () => void, delayMs: number) => void setTimeout(fn, delayMs));
  const minInterval = options.minIntervalMs ?? MIN_FLUSH_INTERVAL_MS;
  const maxBatch = Math.min(options.maxBatch ?? MAX_BATCH, MAX_BATCH);
  const maxQueued = options.maxQueued ?? MAX_QUEUED;

  let queue: QueuedEvent[] = [];
  let lastFlush = -Infinity;
  let timer = false;
  /** Events that already had their one second chance (see `flush`). */
  const retried = new WeakSet<QueuedEvent>();

  // No idempotency key on purpose: the API's key check reads a table that has
  // never been created in production (database/tests/schema-drift.test.ts),
  // so sending one would fail every request. A batch leaves this queue exactly
  // once, so there is nothing for the server to de-duplicate.
  const push = (eventName: FirstPartyEventName, sessionId: string, at: number, properties: EventProperties | undefined) => {
    queue.push({ eventName, sessionId, occurredAt: new Date(at).toISOString(), properties: sanitizeProperties(properties) });
    if (queue.length > maxQueued) queue = queue.slice(queue.length - maxQueued);
  };

  const flush = (final = false): void => {
    timer = false;
    if (!queue.length) return;
    const t = now();
    if (!final && t - lastFlush < minInterval) {
      arm(minInterval - (t - lastFlush));
      return;
    }
    lastFlush = t;
    const batch = queue.slice(0, maxBatch);
    queue = queue.slice(maxBatch);
    try {
      const sent = options.send(batch, final);
      // Analytics must never surface an error to the shopper. A send that
      // REJECTS never reached the server (offline, connection reset), so the
      // batch gets one more try with the next flush. A server error is not
      // retried: part of the batch may already be stored.
      if (sent && typeof (sent as Promise<unknown>).catch === 'function') {
        void (sent as Promise<unknown>).catch(() => {
          if (final) return;
          const again = batch.filter((event) => !retried.has(event));
          if (!again.length) return;
          for (const event of again) retried.add(event);
          queue = again.concat(queue).slice(0, maxQueued);
          arm(minInterval);
        });
      }
    } catch {
      /* dropped */
    }
    if (queue.length) {
      if (final) flush(true);
      else arm(minInterval);
    }
  };

  function arm(delayMs: number) {
    if (timer) return;
    timer = true;
    schedule(() => flush(false), Math.max(0, delayMs));
  }

  return {
    track(eventName: FirstPartyEventName, properties?: EventProperties): void {
      if (!(FIRST_PARTY_EVENTS as readonly string[]).includes(eventName)) return;
      const t = now();
      const s = session(t);
      if (s.isNew && eventName !== 'session.started') push('session.started', s.id, t, undefined);
      push(eventName, s.id, t, properties);
      arm(Math.max(0, minInterval - (t - lastFlush)));
    },
    /** Send what is waiting now; `final` when the page is being hidden or closed. */
    flush,
    pending: () => queue.length,
  };
}

// ── Browser wiring ─────────────────────────────────────────────────────────

const ENDPOINT = '/api/proxy/analytics/events/batch';

function browserSend(events: QueuedEvent[], final: boolean): Promise<unknown> | void {
  const body = JSON.stringify({ events });
  if (final && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    // A beacon is delivered even while the page unloads; a fetch may be cancelled.
    if (navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }))) return;
  }
  return fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
    keepalive: true,
    credentials: 'same-origin',
  });
}

function whenIdle(fn: () => void, delayMs: number): void {
  setTimeout(() => {
    const ric = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
    if (ric) ric(fn, { timeout: 2_000 });
    else fn();
  }, delayMs);
}

let shared: ReturnType<typeof createEventQueue> | null = null;

function getQueue() {
  if (shared || typeof window === 'undefined') return shared;
  shared = createEventQueue({ send: browserSend, schedule: whenIdle });
  const finalFlush = () => shared?.flush(true);
  // `pagehide` covers navigation and bfcache; `visibilitychange` covers a
  // phone switching apps, where `pagehide` often never fires.
  window.addEventListener('pagehide', finalFlush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') finalFlush();
  });
  return shared;
}

/** Record a first-party event. Safe to call anywhere; does nothing on the server. */
export function trackFirstParty(eventName: FirstPartyEventName, properties?: EventProperties): void {
  try {
    getQueue()?.track(eventName, properties);
  } catch {
    /* analytics never breaks the page */
  }
}

/** Make sure this visit has been counted, even if the shopper does nothing else measurable. */
export function ensureSessionStarted(): void {
  try {
    const q = getQueue();
    if (!q) return;
    if (touchSession().isNew) q.track('session.started');
  } catch {
    /* ignore */
  }
}
