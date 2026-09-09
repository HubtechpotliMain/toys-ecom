import { describe, expect, it } from 'vitest';
import { canTransitionStatus, getAllowedTransitions, FULFILLMENT_FOR_STATUS } from '../src/modules/orders/order-engine/order-lifecycle';

describe('order lifecycle', () => {
  it('allows pending → confirmed', () => {
    expect(canTransitionStatus('pending', 'confirmed')).toBe(true);
  });

  it('blocks shipped → pending', () => {
    expect(canTransitionStatus('shipped', 'pending')).toBe(false);
  });

  it('allows cancel before ship', () => {
    expect(canTransitionStatus('confirmed', 'cancelled')).toBe(true);
    expect(canTransitionStatus('packed', 'cancelled')).toBe(true);
    expect(canTransitionStatus('shipped', 'cancelled')).toBe(false);
  });

  it('returns allowed transitions for confirmed', () => {
    expect(getAllowedTransitions('confirmed')).toEqual(
      expect.arrayContaining(['processing', 'cancelled', 'refunded']),
    );
  });

  it('maps fulfillment for shipped/delivered', () => {
    expect(FULFILLMENT_FOR_STATUS.shipped).toBe('shipped');
    expect(FULFILLMENT_FOR_STATUS.delivered).toBe('delivered');
    expect(FULFILLMENT_FOR_STATUS.packed).toBe('packed');
  });

  it('treats same-status as allowed (idempotent)', () => {
    expect(canTransitionStatus('confirmed', 'confirmed')).toBe(true);
  });

  it('rejects cancelled → confirmed', () => {
    expect(canTransitionStatus('cancelled', 'confirmed')).toBe(false);
    expect(getAllowedTransitions('cancelled')).toEqual([]);
  });
});
