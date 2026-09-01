import { createHmac } from 'crypto';

/**
 * Derive the idempotency key for a Cashfree webhook.
 *
 * Cashfree sends `event_id` on API version 2023-08-01. When it is absent the
 * fallback must still be UNIQUE PER EVENT, not per order. It used to fall back
 * to the bare `order_id`, so every event for one order collapsed onto a single
 * key — an ORDER_PAID and the PAYMENT_SUCCESS_WEBHOOK that follows it, or a
 * later refund event, were silently discarded as "duplicates" of whichever
 * arrived first.
 *
 * Including the event type and the payment id keeps genuinely distinct events
 * distinct while still collapsing real redeliveries of the same one. With no
 * identifying fields at all, the body hash is the only stable option.
 *
 * Pure and dependency-free so it can be unit tested without the Nest container.
 */
export function deriveWebhookEventId(
  payload: Record<string, unknown>,
  eventType: string,
  rawBody: string,
): string {
  if (payload.event_id) return String(payload.event_id);

  const dataBlock = payload.data as Record<string, Record<string, unknown>> | undefined;
  const orderId = String(dataBlock?.['order']?.['order_id'] ?? payload.order_id ?? '');
  const paymentId = String(dataBlock?.['payment']?.['cf_payment_id'] ?? '');

  if (orderId || paymentId) return `${eventType}:${orderId}:${paymentId}`;

  return `evt_${createHmac('sha256', 'cf-fallback').update(rawBody).digest('hex').slice(0, 40)}`;
}
