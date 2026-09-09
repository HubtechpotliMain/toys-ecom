import { describe, expect, it } from 'vitest';
import { canTransitionStatus } from '../src/modules/orders/order-engine/order-lifecycle';
import {
  isAlreadyPlacedOrder,
  resolveCheckoutIdempotency,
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

describe('standard shipping rule', () => {
  it('charges ₹49 below ₹200', () => {
    expect(resolveStandardShipping(199)).toBe(49);
    expect(resolveStandardShipping(0)).toBe(49);
  });

  it('is free at ₹200 and above', () => {
    expect(resolveStandardShipping(200)).toBe(0);
    expect(resolveStandardShipping(591)).toBe(0);
  });
});
