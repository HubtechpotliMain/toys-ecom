import { describe, expect, it } from 'vitest';
import { buildUser, buildProduct, buildOrder, fixtures } from './factories';

/**
 * Smoke suite — fast critical-path invariants for CI quality gate.
 * @smoke
 */
describe('Quality smoke @smoke', () => {
  it('factories produce unique ids', () => {
    const a = buildUser();
    const b = buildUser();
    expect(a.id).not.toBe(b.id);
  });

  it('order references user', () => {
    const user = buildUser();
    const order = buildOrder({ userId: user.id, status: 'pending' });
    expect(order.userId).toBe(user.id);
    expect(order.status).toBe('pending');
  });

  it('product has commerce fields', () => {
    const p = buildProduct({ price: 299, stock: 5 });
    expect(p.price).toBeGreaterThan(0);
    expect(p.stock).toBeGreaterThanOrEqual(0);
    expect(p.slug).toBeTruthy();
  });

  it('fixtures provide isolation keys', () => {
    expect(fixtures.guestId()).toMatch(/^guest-/);
    expect(fixtures.idempotencyKey()).toMatch(/^idem-/);
  });
});
