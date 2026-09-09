/**
 * Checkout idempotency vs order lifecycle.
 *
 * A cancelled (or otherwise terminal, non-payable) order must never be
 * confirmed again. The same idempotency key is allowed to start a new pending
 * order after the previous attempt was cancelled — the old row stays cancelled
 * and loses the key so the unique constraint does not block the new attempt.
 */

const IN_FLIGHT = new Set(['pending', 'failed']);

const ALREADY_PLACED = new Set([
  'confirmed',
  'processing',
  'packed',
  'ready_to_ship',
  'shipped',
  'out_for_delivery',
  'delivered',
  'completed',
]);

export type CheckoutIdempotencyAction = 'reuse' | 'replace';

export function resolveCheckoutIdempotency(status: string): CheckoutIdempotencyAction {
  if (IN_FLIGHT.has(status) || ALREADY_PLACED.has(status)) return 'reuse';
  return 'replace';
}

export function isAlreadyPlacedOrder(status: string): boolean {
  return ALREADY_PLACED.has(status);
}

export const CHECKOUT_RETRY_MESSAGE =
  "We couldn't complete this order. Please try placing the order again.";
