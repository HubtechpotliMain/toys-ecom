import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { OrdersService } from '../src/modules/orders/orders.service';

/**
 * getOrderDetail serves both the admin screen and the customer's own order page.
 * Internal audit entries (staff reasons, remittance references, package
 * corrections) must reach admins only.
 */
const at = (s: number) => new Date(Date.UTC(2026, 9, 18, 10, 0, s));

function build() {
  const order = {
    id: 'o1', userId: 'u1', orderNumber: 'ORD-1', status: 'delivered', paymentStatus: 'pending',
    paymentMethod: 'cod', fulfillmentStatus: 'delivered', guestPhone: null, shippingAddress: {},
    warehouseId: null, createdAt: at(0), updatedAt: at(0),
  };
  const history = [
    { id: 'h1', eventType: 'status_change', fromStatus: 'shipped', toStatus: 'delivered', actorType: 'webhook', actorId: null, notes: 'Delivered', metadata: {}, createdAt: at(5) },
    { id: 'h2', eventType: 'payment', fromStatus: 'delivered', toStatus: 'delivered', paymentStatusFrom: 'pending', paymentStatusTo: 'captured', actorType: 'admin', actorId: 'adm-9', notes: 'COD collection recorded — ref UTR123', metadata: { source: 'cod_collection', reference: 'UTR123' }, createdAt: at(4) },
    { id: 'h3', eventType: 'status_change', fromStatus: 'shipped', toStatus: 'delivered', actorType: 'admin', actorId: 'adm-9', notes: 'Manual delivered override: courier call', metadata: { source: 'manual_override' }, createdAt: at(3) },
    { id: 'h4', eventType: 'note', fromStatus: 'processing', toStatus: 'processing', actorType: 'admin', actorId: 'adm-9', notes: 'Package corrected: scale was off', metadata: { source: 'package_edit' }, createdAt: at(2) },
  ];
  const repo = {
    findById: vi.fn(async () => [order]),
    getItems: vi.fn(async () => []),
    getStatusHistory: vi.fn(async () => history),
    findCustomer: vi.fn(async () => [{ firstName: 'A', lastName: 'B', phone: '9', email: 'a@b.c' }]),
  };
  const shipping = { findByOrder: vi.fn(async () => []) };
  const engine = { getAllowedTransitions: vi.fn(() => []) };
  const returns = { findOpenByOrder: vi.fn(async () => []) };
  const svc = new OrdersService(
    repo as never, engine as never, {} as never, {} as never, {} as never, {} as never,
    shipping as never, {} as never, returns as never, {} as never, {} as never, {} as never,
  );
  return svc;
}

describe('OrdersService.getOrderDetail audit visibility', () => {
  it('gives customers neither internal audit rows nor metadata or actor ids', async () => {
    const detail = await build().getOrderDetail('o1', 'u1');
    expect(detail.statusHistory.map((h) => h.id)).toEqual(['h1']);
    const json = JSON.stringify(detail.statusHistory);
    expect(json).not.toContain('UTR123');
    expect(json).not.toContain('courier call');
    expect(json).not.toContain('adm-9');
    expect(detail.statusHistory[0]).not.toHaveProperty('metadata');
    expect(detail.statusHistory[0]).not.toHaveProperty('actorId');
  });

  it('gives admins every row with actor and metadata', async () => {
    const detail = await build().getOrderDetail('o1');
    expect(detail.statusHistory.map((h) => h.id)).toEqual(['h1', 'h2', 'h3', 'h4']);
    expect(detail.statusHistory[1]).toMatchObject({ actorId: 'adm-9', metadata: { source: 'cod_collection', reference: 'UTR123' } });
  });
});
