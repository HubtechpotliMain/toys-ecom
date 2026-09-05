import { AppState } from 'react-native';
import { api } from '@/core/api/client';
import { kv } from '@/core/storage/mmkv';
import { uuidV4 } from '@/core/utils/ids';
import { logger } from '@/core/observability/logger';
import { env } from '@/core/config/env';

export type AnalyticsEvent =
  | 'app_open'
  | 'signup'
  | 'login'
  | 'logout'
  | 'product_view'
  | 'search'
  | 'add_to_cart'
  | 'remove_from_cart'
  | 'wishlist_add'
  | 'wishlist_remove'
  | 'begin_checkout'
  | 'payment_started'
  | 'payment_success'
  | 'payment_failure'
  | 'payment_cancelled'
  | 'purchase'
  | 'coupon_applied'
  | 'coupon_failed'
  | 'push_permission'
  | 'deep_link_open'
  | 'screen_view';

/** Only these property keys ever leave the device — no PII by construction. */
const ALLOWED_PROPS = new Set([
  'productId', 'slug', 'categoryId', 'categorySlug', 'brandId', 'variantId', 'quantity', 'value', 'currency',
  'orderId', 'orderNumber', 'itemCount', 'method', 'query', 'resultCount', 'code', 'reason', 'screen', 'source',
  'status', 'granted', 'path', 'attempt', 'durationMs', 'errorCode', 'position', 'block',
]);

interface QueuedEvent {
  eventName: string;
  idempotencyKey: string;
  occurredAt: string;
  sessionId: string;
  anonymousId: string;
  sourceModule: string;
  properties: Record<string, unknown>;
}

const QUEUE_KEY = 'kj.analytics.queue.v1';
const ANON_KEY = 'kj.analytics.anon';
const FLUSH_INTERVAL_MS = 15_000;
const MAX_BATCH = 50;
const MAX_QUEUE = 500;

/**
 * First-party analytics → POST /analytics/events/batch (already public and
 * idempotent on the API). Events are queued in MMKV so offline usage is not
 * lost, batched on an interval and when the app goes to background.
 */
class Analytics {
  private queue: QueuedEvent[] = kv.getJson<QueuedEvent[]>(QUEUE_KEY) ?? [];
  private sessionId = uuidV4();
  private anonymousId = kv.getString(ANON_KEY) ?? this.newAnon();
  private timer: ReturnType<typeof setInterval> | null = null;
  private flushing = false;

  private newAnon() {
    const id = uuidV4();
    kv.setString(ANON_KEY, id);
    return id;
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => void this.flush(), FLUSH_INTERVAL_MS);
    AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') void this.flush();
      if (state === 'active') this.sessionId = uuidV4();
    });
    this.track('app_open');
  }

  track(eventName: AnalyticsEvent, props: Record<string, unknown> = {}) {
    const properties: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(props)) {
      if (!ALLOWED_PROPS.has(k) || v === undefined || v === null) continue;
      properties[k] = typeof v === 'string' ? v.slice(0, 200) : v;
    }
    this.queue.push({
      eventName,
      idempotencyKey: uuidV4(),
      occurredAt: new Date().toISOString(),
      sessionId: this.sessionId,
      anonymousId: this.anonymousId,
      sourceModule: env.platform,
      properties,
    });
    if (this.queue.length > MAX_QUEUE) this.queue = this.queue.slice(-MAX_QUEUE);
    kv.setJson(QUEUE_KEY, this.queue);
    if (eventName === 'purchase' || eventName === 'payment_failure') void this.flush();
  }

  screen(name: string, props: Record<string, unknown> = {}) {
    this.track('screen_view', { screen: name, ...props });
  }

  async flush() {
    if (this.flushing || !this.queue.length) return;
    this.flushing = true;
    const batch = this.queue.slice(0, MAX_BATCH);
    try {
      await api.post('/analytics/events/batch', { events: batch }, { retry: 'never', timeoutMs: 8_000 });
      this.queue = this.queue.slice(batch.length);
      kv.setJson(QUEUE_KEY, this.queue);
    } catch (err) {
      logger.debug('analytics.flush.failed', { count: batch.length, err: String(err) });
    } finally {
      this.flushing = false;
    }
  }
}

export const analytics = new Analytics();
