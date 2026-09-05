import { useCheckoutStore } from '../store';

describe('checkout draft', () => {
  beforeEach(() => useCheckoutStore.getState().reset());

  it('keeps one idempotency key for the whole attempt and only rotates on reset', () => {
    const key = useCheckoutStore.getState().idempotencyKey;
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    useCheckoutStore.getState().update({ giftWrap: true, paymentMethod: 'cod' });
    expect(useCheckoutStore.getState().idempotencyKey).toBe(key);
    useCheckoutStore.getState().markOrderCreated('o1', 'KJ-1', { total: '1499.00', itemCount: 2 });
    expect(useCheckoutStore.getState().idempotencyKey).toBe(key);
    expect(useCheckoutStore.getState().orderId).toBe('o1');
    expect(useCheckoutStore.getState().orderTotal).toBe('1499.00');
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

  it('switching the payment method keeps the pending order (the API can move it to COD)', () => {
    useCheckoutStore.getState().markOrderCreated('o1', 'KJ-1');
    const key = useCheckoutStore.getState().idempotencyKey;
    useCheckoutStore.getState().update({ paymentMethod: 'cod' });
    expect(useCheckoutStore.getState().orderId).toBe('o1');
    expect(useCheckoutStore.getState().idempotencyKey).toBe(key);
  });

  it('changing the address or gift options after an order exists abandons it and rotates the key', () => {
    useCheckoutStore.getState().update({ addressId: 'a1' });
    useCheckoutStore.getState().markOrderCreated('o1', 'KJ-1', { total: '999.00' });
    const key = useCheckoutStore.getState().idempotencyKey;
    useCheckoutStore.getState().update({ addressId: 'a2' });
    const s = useCheckoutStore.getState();
    expect(s.orderId).toBeNull();
    expect(s.orderNumber).toBeNull();
    expect(s.orderTotal).toBeNull();
    expect(s.addressId).toBe('a2');
    expect(s.idempotencyKey).not.toBe(key);
  });

  it('an unchanged order field does not abandon the order', () => {
    useCheckoutStore.getState().update({ giftWrap: true });
    useCheckoutStore.getState().markOrderCreated('o1', 'KJ-1');
    useCheckoutStore.getState().update({ giftWrap: true });
    expect(useCheckoutStore.getState().orderId).toBe('o1');
  });

  it('abandonOrder forgets the order but keeps the shopper choices', () => {
    useCheckoutStore.getState().update({ addressId: 'a1', giftWrap: true });
    useCheckoutStore.getState().markOrderCreated('o1', 'KJ-1');
    const key = useCheckoutStore.getState().idempotencyKey;
    useCheckoutStore.getState().abandonOrder();
    const s = useCheckoutStore.getState();
    expect(s.orderId).toBeNull();
    expect(s.addressId).toBe('a1');
    expect(s.giftWrap).toBe(true);
    expect(s.idempotencyKey).not.toBe(key);
  });
});
