import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { ShippingService } from '../src/modules/shipping/shipping.service';
import { OrderEngineService } from '../src/modules/orders/order-engine/order-engine.service';
import {
  shouldApplyCourierOrderStatus,
  shouldApplyShipmentStatus,
} from '../src/modules/shipping/courier-status-order';

describe('shipment status ordering', () => {
  it('moves forward but never back', () => {
    expect(shouldApplyShipmentStatus('awb_assigned', 'picked_up')).toBe(true);
    expect(shouldApplyShipmentStatus('picked_up', 'in_transit')).toBe(true);
    expect(shouldApplyShipmentStatus('in_transit', 'picked_up')).toBe(false);
    expect(shouldApplyShipmentStatus('out_for_delivery', 'in_transit')).toBe(false);
  });

  it('treats delivered, RTO delivered and cancelled as final', () => {
    for (const final of ['delivered', 'rto_delivered', 'cancelled']) {
      for (const next of ['in_transit', 'out_for_delivery', 'ndr', 'rto_initiated', 'delivered']) {
        expect(shouldApplyShipmentStatus(final, next), `${final} <- ${next}`).toBe(false);
      }
    }
  });

  it('lets exceptions happen in transit, and a delivery retry follow an NDR', () => {
    expect(shouldApplyShipmentStatus('in_transit', 'ndr')).toBe(true);
    expect(shouldApplyShipmentStatus('out_for_delivery', 'rto_initiated')).toBe(true);
    expect(shouldApplyShipmentStatus('ndr', 'out_for_delivery')).toBe(true);
  });

  it('does not let a stale forward event undo a return to origin', () => {
    expect(shouldApplyShipmentStatus('rto_initiated', 'in_transit')).toBe(false);
    expect(shouldApplyShipmentStatus('rto_initiated', 'rto_in_transit')).toBe(true);
    expect(shouldApplyShipmentStatus('rto_in_transit', 'rto_delivered')).toBe(true);
  });

  it('ignores an exact repeat', () => {
    expect(shouldApplyShipmentStatus('in_transit', 'in_transit')).toBe(false);
  });
});

describe('order status ordering for courier events', () => {
  it('applies forward and same-step moves (per-event customer updates keep working)', () => {
    expect(shouldApplyCourierOrderStatus('ready_to_ship', 'shipped')).toBe(true);
    expect(shouldApplyCourierOrderStatus('shipped', 'shipped')).toBe(true);
    expect(shouldApplyCourierOrderStatus('shipped', 'out_for_delivery')).toBe(true);
    expect(shouldApplyCourierOrderStatus('out_for_delivery', 'delivered')).toBe(true);
  });

  it('never moves backwards or repeats a delivery', () => {
    expect(shouldApplyCourierOrderStatus('delivered', 'shipped')).toBe(false);
    expect(shouldApplyCourierOrderStatus('delivered', 'out_for_delivery')).toBe(false);
    expect(shouldApplyCourierOrderStatus('delivered', 'delivered')).toBe(false);
    expect(shouldApplyCourierOrderStatus('out_for_delivery', 'shipped')).toBe(false);
  });

  it('never touches orders outside the fulfilment path', () => {
    for (const s of ['pending', 'failed', 'cancelled', 'refunded', 'completed', 'partially_returned', 'partially_refunded']) {
      expect(shouldApplyCourierOrderStatus(s, 'shipped'), s).toBe(false);
      expect(shouldApplyCourierOrderStatus(s, 'delivered'), s).toBe(false);
    }
  });

  it('applies RTO delivery only to a parcel still with the courier', () => {
    expect(shouldApplyCourierOrderStatus('shipped', 'partially_returned')).toBe(true);
    expect(shouldApplyCourierOrderStatus('out_for_delivery', 'partially_returned')).toBe(true);
    expect(shouldApplyCourierOrderStatus('delivered', 'partially_returned')).toBe(false);
    expect(shouldApplyCourierOrderStatus('ready_to_ship', 'partially_returned')).toBe(false);
  });

  it('applies a provider cancel only before dispatch', () => {
    expect(shouldApplyCourierOrderStatus('ready_to_ship', 'cancelled')).toBe(true);
    expect(shouldApplyCourierOrderStatus('confirmed', 'cancelled')).toBe(true);
    expect(shouldApplyCourierOrderStatus('shipped', 'cancelled')).toBe(false);
    expect(shouldApplyCourierOrderStatus('delivered', 'cancelled')).toBe(false);
  });
});

/** The real handler with in-memory collaborators. */
function setup(orderStatus: string, shipmentStatus: string) {
  const order = { id: 'o1', userId: 'u1', orderNumber: 'ORD-1', status: orderStatus, paymentStatus: 'captured', fulfillmentStatus: 'shipped' };
  const shipment = { id: 's1', orderId: 'o1', awbCode: 'AWB1', status: shipmentStatus, shippedAt: new Date() };
  const seen = new Set<string>();
  const repo = {
    findWebhookByHash: vi.fn(async (hash: string) => (seen.has(hash) ? [{ id: 'w', processed: true }] : [])),
    saveWebhookEvent: vi.fn(async (e: { payloadHash: string }) => {
      seen.add(e.payloadHash);
      return [{ id: 'w1', processed: false }];
    }),
    markWebhookProcessed: vi.fn(async () => undefined),
    findByAwb: vi.fn(async () => [shipment]),
    findByShiprocketShipmentId: vi.fn(async () => []),
    update: vi.fn(async (_id: string, patch: Record<string, unknown>) => {
      Object.assign(shipment, patch);
      return [shipment];
    }),
    addTracking: vi.fn(async () => undefined),
    addTrackingEvent: vi.fn(async () => undefined),
  };
  const history: Array<Record<string, unknown>> = [];
  const ordersRepo = {
    findById: vi.fn(async () => [{ ...order }]),
    updateIfStatus: vi.fn(async (_id: string, expected: string, patch: Record<string, unknown>) => {
      if (order.status !== expected) return [];
      Object.assign(order, patch);
      return [order];
    }),
    update: vi.fn(async (_id: string, patch: Record<string, unknown>) => {
      Object.assign(order, patch);
      return [order];
    }),
    addStatusHistory: vi.fn(async (h: Record<string, unknown>) => {
      history.push(h);
      return [h];
    }),
    markItemsShipped: vi.fn(async () => undefined),
  };
  const notifications = { sendShipmentUpdate: vi.fn(async () => undefined) };
  const engine = new OrderEngineService(ordersRepo as never);
  const analytics = { emit: vi.fn() };
  const marketing = { emit: vi.fn() };
  const svc = new ShippingService(
    repo as never, ordersRepo as never, engine, {} as never, {} as never, notifications as never,
    {} as never, {} as never, marketing as never, analytics as never, {} as never, {} as never, {} as never,
  );
  return { svc, order, shipment, repo, history, notifications, analytics };
}

const event = (status: string, extra: Record<string, unknown> = {}) => ({ awb: 'AWB1', current_status: status, ...extra });

describe('ShippingService.handleWebhook ordering', () => {
  it('does not drag a delivered order back when a late "In Transit" arrives', async () => {
    const { svc, order, shipment, history, notifications, repo } = setup('delivered', 'delivered');
    const res = await svc.handleWebhook(event('In Transit', { activity: 'late scan' }));
    expect(res).toMatchObject({ processed: true, skipped: 'stale_or_inapplicable_event' });
    expect(order.status).toBe('delivered');
    expect(shipment.status).toBe('delivered');
    expect(history).toHaveLength(0);
    expect(notifications.sendShipmentUpdate).not.toHaveBeenCalled();
    // The scan is still kept in the tracking history.
    expect(repo.addTrackingEvent).toHaveBeenCalledTimes(1);
    expect(repo.markWebhookProcessed).toHaveBeenCalled();
  });

  it('applies a normal forward event and notifies once', async () => {
    const { svc, order, shipment, notifications } = setup('shipped', 'in_transit');
    await svc.handleWebhook(event('Out For Delivery'));
    expect(order.status).toBe('out_for_delivery');
    expect(shipment.status).toBe('out_for_delivery');
    expect(notifications.sendShipmentUpdate).toHaveBeenCalledTimes(1);
  });

  it('delivers once: an identical retry is a duplicate, a second delivered event is ignored', async () => {
    const { svc, order, history, notifications, analytics } = setup('out_for_delivery', 'out_for_delivery');
    await svc.handleWebhook(event('Delivered', { activity: 'handed over' }));
    expect(order.status).toBe('delivered');
    const afterFirst = history.length;

    const dup = await svc.handleWebhook(event('Delivered', { activity: 'handed over' }));
    expect(dup).toMatchObject({ processed: false, reason: 'duplicate' });

    const again = await svc.handleWebhook(event('Delivered', { activity: 'second scan, different payload' }));
    expect(again).toMatchObject({ skipped: 'stale_or_inapplicable_event' });
    expect(history).toHaveLength(afterFirst);
    expect(notifications.sendShipmentUpdate).toHaveBeenCalledTimes(1);
    expect(analytics.emit).toHaveBeenCalledTimes(1);
  });

  it('leaves a cancelled order alone', async () => {
    const { svc, order, notifications } = setup('cancelled', 'cancelled');
    await svc.handleWebhook(event('In Transit'));
    expect(order.status).toBe('cancelled');
    expect(notifications.sendShipmentUpdate).not.toHaveBeenCalled();
  });

  it('does not cancel a parcel that already left the warehouse', async () => {
    const { svc, order } = setup('shipped', 'in_transit');
    await svc.handleWebhook(event('Cancelled'));
    expect(order.status).toBe('shipped');
  });
});
