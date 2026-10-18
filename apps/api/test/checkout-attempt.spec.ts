import { describe, expect, it } from 'vitest';
import { canTransitionStatus } from '../src/modules/orders/order-engine/order-lifecycle';
import {
  isAlreadyPlacedOrder,
  resolveCheckoutIdempotency,
  shouldReuseExistingOrder,
} from '../src/modules/checkout/checkout-attempt';
import { resolveStandardShipping } from '../src/modules/cart/shipping-rule';

describe('checkout attempt idempotency', () => {
  it('reuses a pending order for the same idempotency key', () => {
    expect(resolveCheckoutIdempotency('pending')).toBe('reuse');
  });

  it('reuses an already placed order so a retry does not duplicate it', () => {
    expect(resolveCheckoutIdempotency('confirmed')).toBe('reuse');
    expect(resolveCheckoutIdempotency('processing')).toBe('reuse');
    expect(isAlreadyPlacedOrder('confirmed')).toBe(true);
  });

  it('does not reuse a cancelled order — a new attempt must be created', () => {
    expect(resolveCheckoutIdempotency('cancelled')).toBe('replace');
    expect(resolveCheckoutIdempotency('refunded')).toBe('replace');
  });

  it('keeps cancelled → confirmed illegal', () => {
    expect(canTransitionStatus('cancelled', 'confirmed')).toBe(false);
    expect(canTransitionStatus('pending', 'confirmed')).toBe(true);
  });
});

describe('multiple orders per customer / duplicate-submission protection', () => {
  const cartA = [{ variantId: 'v1', quantity: 1 }];
  const cartAB = [
    { variantId: 'v2', quantity: 2 },
    { variantId: 'v1', quantity: 1 },
  ];

  it('same key + same cart while pending is a retry: return the same order', () => {
    expect(shouldReuseExistingOrder('pending', cartA, cartA)).toBe(true);
    // line order must not matter
    expect(shouldReuseExistingOrder('pending', cartAB, [...cartAB].reverse())).toBe(true);
  });

  it('a pending order under a stale key does not swallow a different cart', () => {
    expect(shouldReuseExistingOrder('pending', cartA, cartAB)).toBe(false);
    expect(shouldReuseExistingOrder('pending', cartA, [{ variantId: 'v1', quantity: 2 }])).toBe(false);
  });

  it('a failed-payment order is only reused for the same cart', () => {
    expect(shouldReuseExistingOrder('failed', cartA, cartA)).toBe(true);
    expect(shouldReuseExistingOrder('failed', cartA, cartAB)).toBe(false);
  });

  it('a placed order is always returned for its key, so a retry never double-orders', () => {
    expect(shouldReuseExistingOrder('confirmed', cartA, cartAB)).toBe(true);
    expect(shouldReuseExistingOrder('processing', cartA, [])).toBe(true);
  });

  it('cancelled/refunded never reused', () => {
    expect(shouldReuseExistingOrder('cancelled', cartA, cartA)).toBe(false);
  });
});

describe('standard shipping rule', () => {
  it('charges ₹49 below ₹300', () => {
    expect(resolveStandardShipping(299)).toBe(49);
    expect(resolveStandardShipping(299.99)).toBe(49);
    expect(resolveStandardShipping(0)).toBe(49);
  });

  it('is free at ₹300 and above', () => {
    expect(resolveStandardShipping(300)).toBe(0);
    expect(resolveStandardShipping(591)).toBe(0);
  });
});
