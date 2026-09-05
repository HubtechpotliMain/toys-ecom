import { useCheckoutStore } from '../store';

describe('checkout draft', () => {
  beforeEach(() => useCheckoutStore.getState().reset());

  it('keeps one idempotency key for the whole attempt and only rotates on reset', () => {
    const key = useCheckoutStore.getState().idempotencyKey;
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    useCheckoutStore.getState().update({ giftWrap: true, paymentMethod: 'cod' });
    expect(useCheckoutStore.getState().idempotencyKey).toBe(key);
    useCheckoutStore.getState().markOrderCreated('o1', 'KJ-1');
    expect(useCheckoutStore.getState().idempotencyKey).toBe(key);
    expect(useCheckoutStore.getState().orderId).toBe('o1');
    useCheckoutStore.getState().reset();
    expect(useCheckoutStore.getState().idempotencyKey).not.toBe(key);
    expect(useCheckoutStore.getState().orderId).toBeNull();
  });

  it('buy-now starts a fresh draft (new key, no stale order id)', () => {
    useCheckoutStore.getState().markOrderCreated('old', 'KJ-0');
    const before = useCheckoutStore.getState().idempotencyKey;
    useCheckoutStore.getState().startBuyNow('variant-1', 2);
    const s = useCheckoutStore.getState();
    expect(s.buyNow).toEqual({ variantId: 'variant-1', quantity: 2 });
    expect(s.orderId).toBeNull();
    expect(s.idempotencyKey).not.toBe(before);
  });
});
