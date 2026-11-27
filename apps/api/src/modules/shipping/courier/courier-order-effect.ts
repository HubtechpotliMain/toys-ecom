import type { DbTransaction } from '@repo/database';
import type { OrdersRepository } from '../../orders/orders.repository';
import type { OrderEngineService } from '../../orders/order-engine/order-engine.service';
import type { OmsFulfillmentStatus, OrderActorType } from '../../orders/order-engine/order-lifecycle';
import { shouldApplyCourierOrderStatus } from '../courier-status-order';
import { orderEffectFor, type CourierStatus } from './courier-status';

/**
 * The one way a courier event moves an order, shared by Amazon polling, the
 * Shiprocket webhook and manual shipments.
 *
 * Courier transitions are forced (the lifecycle table does not know courier
 * steps such as ready_to_ship → out_for_delivery), so the ladder check here is
 * the guard: never backwards, never a repeat delivery, never an order outside
 * the fulfilment path (shouldApplyCourierOrderStatus).
 */
export interface CourierOrderDeps {
  orders: Pick<OrdersRepository, 'findById' | 'markItemsShipped'>;
  engine: Pick<OrderEngineService, 'transition'>;
}

export interface CourierOrderTarget {
  orderStatus: string;
  fulfillmentStatus: OmsFulfillmentStatus;
}

export interface ApplyCourierOrderInput {
  orderId: string;
  target: CourierOrderTarget;
  /** Mark the order's items shipped when the order enters shipped/out_for_delivery. */
  shipItems: boolean;
  actorType: OrderActorType;
  actorId?: string;
  notes: string;
  metadata: Record<string, unknown>;
  /** Inside a transaction a failure must abort it, so nothing is swallowed. */
  tx?: DbTransaction;
}

export interface ApplyCourierOrderResult {
  applied: boolean;
  fromStatus: string | null;
}

export async function applyCourierOrderTransition(
  deps: CourierOrderDeps,
  input: ApplyCourierOrderInput,
): Promise<ApplyCourierOrderResult> {
  const [order] = input.tx ? await deps.orders.findById(input.orderId, input.tx) : await deps.orders.findById(input.orderId);
  if (!order || !shouldApplyCourierOrderStatus(order.status, input.target.orderStatus)) {
    return { applied: false, fromStatus: order?.status ?? null };
  }
  if (input.shipItems && (input.target.orderStatus === 'shipped' || input.target.orderStatus === 'out_for_delivery')) {
    // Inside a transaction a failure aborts it; outside, the historical behaviour is best effort.
    if (input.tx) await deps.orders.markItemsShipped(input.orderId, input.tx);
    else await Promise.resolve(deps.orders.markItemsShipped(input.orderId)).catch(() => undefined);
  }
  await deps.engine.transition({
    orderId: input.orderId,
    toStatus: input.target.orderStatus,
    fulfillmentStatus: input.target.fulfillmentStatus,
    actorType: input.actorType,
    ...(input.actorId ? { actorId: input.actorId } : {}),
    eventType: 'fulfillment',
    notes: input.notes,
    metadata: input.metadata,
    force: true,
    ...(input.tx ? { tx: input.tx } : {}),
  });
  return { applied: true, fromStatus: order.status };
}

/** Normalized courier status → order effect (null when the status has none). */
export function courierOrderTarget(status: CourierStatus): (CourierOrderTarget & { notify: string | null }) | null {
  return orderEffectFor(status);
}
