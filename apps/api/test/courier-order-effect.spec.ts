/* eslint-disable @typescript-eslint/no-explicit-any -- in-memory fakes */
import { describe, expect, it, vi } from 'vitest';
import { CourierTrackingService } from '../src/modules/shipping/courier/courier-tracking.service';

/**
 * Characterization of how Amazon polling drives the order (written before
 * applyToOrder was extracted into the shared helper used by manual shipments).
 * These pin the exact transition arguments, item shipping and notification so
 * the refactor cannot change behaviour.
 */
function harness(orderStatus: string, shipmentStatus: string, code: string) {
  const shipment: any = { id: 's1', orderId: 'o1', provider: 'amazon_shipping', status: shipmentStatus, trackingId: 'TBA1', carrierId: 'ATS' };
  const repo = {
    getShipment: async () => shipment,
    insertTrackingEvent: async () => true,
    transitionShipmentStatus: async (_id: string, from: string[], to: string) => {
      if (!from.includes(shipment.status)) return null;
      shipment.status = to;
      return shipment;
    },
    updateShipment: async (_id: string, v: any) => Object.assign(shipment, v),
  };
  const provider = {
    capabilities: { trackingPush: false, tracking: true },
    track: async () => ({ trackingId: 'TBA1', summaryStatus: null, raw: {}, events: [{ providerCode: code, description: code, occurredAt: new Date('2026-11-20T10:00:00Z'), location: null, raw: {} }] }),
  };
  const engine = { transition: vi.fn(async () => undefined) };
  const orders = { findById: vi.fn(async () => [{ id: 'o1', status: orderStatus }]), markItemsShipped: vi.fn(async () => undefined) };
  const notifications = { sendShipmentUpdate: vi.fn(async () => undefined) };
  const svc = new CourierTrackingService(
    repo as never,
    { get: () => provider, all: () => [] } as never,
    orders as never,
    engine as never,
    notifications as never,
    { incr: async () => 1, del: async () => undefined } as never,
  );
  return { svc, engine, orders, notifications };
}

describe('Amazon polling → order (characterization)', () => {
  it('pickup ships the order with the exact transition arguments, ships items and notifies "Shipped"', async () => {
    const t = harness('ready_to_ship', 'BOOKED', 'PickupDone');
    await t.svc.syncShipment('s1');
    expect(t.orders.markItemsShipped).toHaveBeenCalledWith('o1');
    expect(t.engine.transition).toHaveBeenCalledTimes(1);
    expect(t.engine.transition).toHaveBeenCalledWith({
      orderId: 'o1',
      toStatus: 'shipped',
      fulfillmentStatus: 'shipped',
      actorType: 'webhook',
      eventType: 'fulfillment',
      notes: 'Courier tracking: PICKED_UP (TBA1)',
      metadata: { trackingId: 'TBA1', courierStatus: 'PICKED_UP' },
      force: true,
    });
    expect(t.notifications.sendShipmentUpdate).toHaveBeenCalledWith('o1', 'Shipped');
  });

  it('out for delivery moves the order and notifies', async () => {
    const t = harness('shipped', 'IN_TRANSIT', 'OutForDelivery');
    await t.svc.syncShipment('s1');
    expect(t.engine.transition).toHaveBeenCalledWith(expect.objectContaining({ toStatus: 'out_for_delivery', fulfillmentStatus: 'shipped' }));
    expect(t.orders.markItemsShipped).toHaveBeenCalled();
    expect(t.notifications.sendShipmentUpdate).toHaveBeenCalledWith('o1', 'Out for delivery');
  });

  it('delivery marks the order delivered without re-shipping items', async () => {
    const t = harness('out_for_delivery', 'OUT_FOR_DELIVERY', 'Delivered');
    await t.svc.syncShipment('s1');
    expect(t.engine.transition).toHaveBeenCalledWith(expect.objectContaining({ toStatus: 'delivered', fulfillmentStatus: 'delivered' }));
    expect(t.orders.markItemsShipped).not.toHaveBeenCalled();
    expect(t.notifications.sendShipmentUpdate).toHaveBeenCalledWith('o1', 'Delivered');
  });

  it('an NDR keeps the order shipped and sends nothing', async () => {
    const t = harness('shipped', 'IN_TRANSIT', 'Undeliverable');
    await t.svc.syncShipment('s1');
    expect(t.engine.transition).toHaveBeenCalledWith(expect.objectContaining({ toStatus: 'shipped' }));
    expect(t.notifications.sendShipmentUpdate).not.toHaveBeenCalled();
  });

  it('never moves a delivered order backwards and sends nothing', async () => {
    const t = harness('delivered', 'IN_TRANSIT', 'OutForDelivery');
    await t.svc.syncShipment('s1');
    expect(t.engine.transition).not.toHaveBeenCalled();
    expect(t.notifications.sendShipmentUpdate).not.toHaveBeenCalled();
  });

  it('leaves orders outside the fulfilment ladder alone', async () => {
    const t = harness('cancelled', 'BOOKED', 'PickupDone');
    await t.svc.syncShipment('s1');
    expect(t.engine.transition).not.toHaveBeenCalled();
  });

  it('a status without an order effect (booked) touches nothing', async () => {
    const t = harness('ready_to_ship', 'PENDING', 'ReadyForReceive');
    await t.svc.syncShipment('s1');
    expect(t.engine.transition).not.toHaveBeenCalled();
    expect(t.orders.findById).not.toHaveBeenCalled();
  });
});
