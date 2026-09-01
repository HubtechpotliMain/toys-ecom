import { describe, expect, it } from 'vitest';
import { deriveWebhookEventId } from '../src/modules/payments/webhook-identity';

const body = (o: unknown) => JSON.stringify(o);

describe('deriveWebhookEventId', () => {
  it('prefers Cashfree event_id when present', () => {
    const payload = { event_id: 'evt_123', data: { order: { order_id: 'cf_A' } } };
    expect(deriveWebhookEventId(payload, 'PAYMENT_SUCCESS_WEBHOOK', body(payload))).toBe('evt_123');
  });

  // The regression: without event_id the key used to be the bare order_id, so
  // the second distinct event for an order was dropped as a "duplicate" of the
  // first and never processed.
  it('keeps distinct event types for the same order distinct', () => {
    const paid = { data: { order: { order_id: 'cf_A' } } };
    const dropped = { data: { order: { order_id: 'cf_A' } } };
    const a = deriveWebhookEventId(paid, 'PAYMENT_SUCCESS_WEBHOOK', body(paid));
    const b = deriveWebhookEventId(dropped, 'PAYMENT_USER_DROPPED_WEBHOOK', body(dropped));
    expect(a).not.toBe(b);
  });

  it('still collapses a genuine redelivery of the same event', () => {
    const payload = { data: { order: { order_id: 'cf_A' }, payment: { cf_payment_id: '99' } } };
    const first = deriveWebhookEventId(payload, 'PAYMENT_SUCCESS_WEBHOOK', body(payload));
    const retry = deriveWebhookEventId(payload, 'PAYMENT_SUCCESS_WEBHOOK', body(payload));
    expect(first).toBe(retry);
  });

  it('separates two payment attempts on the same order', () => {
    const attempt1 = { data: { order: { order_id: 'cf_A' }, payment: { cf_payment_id: '1' } } };
    const attempt2 = { data: { order: { order_id: 'cf_A' }, payment: { cf_payment_id: '2' } } };
    expect(deriveWebhookEventId(attempt1, 'PAYMENT_FAILED_WEBHOOK', body(attempt1))).not.toBe(
      deriveWebhookEventId(attempt2, 'PAYMENT_FAILED_WEBHOOK', body(attempt2)),
    );
  });

  it('falls back to a body hash when nothing identifying is present', () => {
    const payload = { some: 'thing' };
    const key = deriveWebhookEventId(payload, 'UNKNOWN', body(payload));
    expect(key).toMatch(/^evt_[0-9a-f]{40}$/);
    // Deterministic, so a redelivery of the same body still dedupes.
    expect(deriveWebhookEventId(payload, 'UNKNOWN', body(payload))).toBe(key);
  });

  it('produces different fallback keys for different bodies', () => {
    const a = { some: 'thing' };
    const b = { some: 'other' };
    expect(deriveWebhookEventId(a, 'UNKNOWN', body(a))).not.toBe(
      deriveWebhookEventId(b, 'UNKNOWN', body(b)),
    );
  });
});
