/**
 * Ordering rules for courier (Shiprocket) status events.
 *
 * Webhooks arrive out of order and more than once. Applying every event as
 * "the current status" lets a late "In Transit" drag a Delivered order back to
 * Shipped (and re-notify the customer). The webhook handler applies order-level
 * transitions with `force: true`, so nothing downstream would stop it — these
 * pure checks are the stop.
 *
 * The tracking history still records every event; only the *current* status of
 * the shipment and the order is protected from going backwards.
 */

/** Shipment statuses on the normal forward path. */
const SHIPMENT_LADDER: Record<string, number> = {
  create_pending: 0,
  created: 0,
  pending: 0,
  awb_assigned: 1,
  pickup_scheduled: 2,
  picked_up: 3,
  shipped: 3,
  in_transit: 4,
  out_for_delivery: 5,
  delivered: 6,
};

/** Once reached, no later event may change the shipment's status. */
const SHIPMENT_TERMINAL = new Set(['delivered', 'rto_delivered', 'cancelled']);

export function shouldApplyShipmentStatus(current: string | null | undefined, next: string): boolean {
  const cur = String(current ?? '');
  if (cur === next) return false;
  if (SHIPMENT_TERMINAL.has(cur)) return false;
  // Return-to-origin has begun: a stale forward event must not undo it.
  if (cur.startsWith('rto_')) return next.startsWith('rto_') && next !== 'rto_initiated';
  const nextRank = SHIPMENT_LADDER[next];
  const curRank = SHIPMENT_LADDER[cur];
  // Exceptions (NDR, RTO, cancelled, failed) can happen at any point in transit.
  if (nextRank === undefined) return true;
  // Unknown current status (e.g. create_failed): accept the event.
  if (curRank === undefined) return true;
  return nextRank > curRank;
}

const ORDER_LADDER: Record<string, number> = {
  confirmed: 0,
  processing: 1,
  packed: 2,
  ready_to_ship: 3,
  shipped: 4,
  out_for_delivery: 5,
  delivered: 6,
};

/**
 * May a courier event move the order to `target`?
 *
 * - Forward or same-step moves apply (same-step keeps per-event customer
 *   updates, e.g. Picked Up then In Transit, both "shipped").
 * - Never backwards, and a repeat "delivered" is ignored.
 * - RTO delivery applies only to an order still with the courier.
 * - A provider-side cancel applies only before dispatch: after that it would
 *   cancel a parcel that left the warehouse, with no refund or restock.
 * - Orders outside the fulfilment ladder (pending, failed, cancelled,
 *   refunded, completed, partially_*) are never touched by courier events.
 */
export function shouldApplyCourierOrderStatus(current: string, target: string): boolean {
  const cur = ORDER_LADDER[current];
  if (cur === undefined) return false;
  if (target === 'partially_returned') return current === 'shipped' || current === 'out_for_delivery';
  if (target === 'cancelled') return cur <= ORDER_LADDER['ready_to_ship']!;
  const tgt = ORDER_LADDER[target];
  if (tgt === undefined) return false;
  if (target === 'delivered' && current === 'delivered') return false;
  return tgt >= cur;
}
