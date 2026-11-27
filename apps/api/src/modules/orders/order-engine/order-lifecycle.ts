export const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'processing',
  'packed',
  'ready_to_ship',
  'shipped',
  'out_for_delivery',
  'delivered',
  'completed',
  'cancelled',
  'refunded',
  'failed',
  'partially_returned',
  'partially_refunded',
] as const;

export type OmsOrderStatus = (typeof ORDER_STATUSES)[number];

export type OmsPaymentStatus = 'pending' | 'authorized' | 'captured' | 'failed' | 'refunded';
export type OmsFulfillmentStatus = 'unfulfilled' | 'packed' | 'shipped' | 'delivered' | 'returned';
export type OrderEventType = 'status_change' | 'payment' | 'fulfillment' | 'note' | 'system';
export type OrderActorType = 'customer' | 'admin' | 'system' | 'webhook';

/** Allowed order status transitions (from → to[]) */
export const ORDER_STATUS_TRANSITIONS: Record<string, readonly string[]> = {
  pending: ['confirmed', 'cancelled', 'failed'],
  confirmed: ['processing', 'cancelled', 'refunded'],
  processing: ['packed', 'cancelled', 'refunded'],
  packed: ['ready_to_ship', 'cancelled', 'refunded'],
  ready_to_ship: ['shipped', 'cancelled', 'refunded'],
  shipped: ['out_for_delivery', 'delivered', 'refunded', 'partially_returned'],
  out_for_delivery: ['delivered', 'refunded', 'partially_returned'],
  delivered: ['completed', 'refunded', 'partially_returned', 'partially_refunded'],
  completed: ['refunded', 'partially_returned', 'partially_refunded'],
  cancelled: [],
  refunded: [],
  failed: ['pending', 'cancelled'],
  partially_returned: ['refunded', 'partially_refunded', 'completed'],
  partially_refunded: ['refunded', 'completed'],
};

/** Fulfillment auto-map when order status changes */
export const FULFILLMENT_FOR_STATUS: Partial<Record<string, OmsFulfillmentStatus>> = {
  packed: 'packed',
  ready_to_ship: 'packed',
  shipped: 'shipped',
  out_for_delivery: 'shipped',
  delivered: 'delivered',
  completed: 'delivered',
};

import type { DbTransaction } from '@repo/database';

export interface OrderTransitionInput {
  orderId: string;
  toStatus?: string;
  paymentStatus?: OmsPaymentStatus;
  fulfillmentStatus?: OmsFulfillmentStatus;
  eventType?: OrderEventType;
  actorType?: OrderActorType;
  actorId?: string;
  notes?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  /** Skip lifecycle validation (system corrections only) */
  force?: boolean;
  /** Run inside the caller's transaction, so the order move commits or rolls back with it. */
  tx?: DbTransaction;
}

export function canTransitionStatus(from: string, to: string): boolean {
  if (from === to) return true;
  const allowed = ORDER_STATUS_TRANSITIONS[from];
  return Array.isArray(allowed) && allowed.includes(to);
}

export function getAllowedTransitions(from: string): string[] {
  return [...(ORDER_STATUS_TRANSITIONS[from] ?? [])];
}
