import { and, inArray, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { orders } from '@repo/database';
import {
  CANCELLED_VIEW_STATUSES,
  CAPTURE_AMOUNT_TOLERANCE,
  CLOSED_STATUSES,
  DELIVERED_STATUSES,
  IN_TRANSIT_STATUSES,
  POST_DELIVERY_STATUSES,
  QUEUE_STATUSES,
} from './order-fulfillment-policy';

/**
 * SQL form of order-fulfillment-policy.ts. The two evidence expressions below
 * are the database half of `PaymentEvidence`; every list, count, export and
 * write-path check selects them rather than re-deriving eligibility, so the
 * queue a team sees and the guard that refuses a transition cannot disagree.
 *
 * Both are correlated EXISTS lookups on indexed foreign keys
 * (idx_transactions_order, idx_order_status_history_order), evaluated per row
 * of an already-paginated page or inside a filtered count.
 */

/**
 * Outer-table references for the fragments below, as explicit qualified
 * identifiers rather than Drizzle column objects.
 *
 * Why: when a query selects from ONE table, Drizzle renders any column that is a
 * direct chunk of a selected SQL fragment WITHOUT its table name. Inside these
 * correlated subqueries an unqualified "id" binds to the subquery's own table
 * (transactions / order_status_history), so the lookup silently matches nothing
 * and every order reads as unverified. With a join (the list view) the columns
 * stay qualified, which is how that bug passed a list-only check. Raw qualified
 * identifiers are not touched by that rewrite, so these fragments behave the
 * same in a single-table select, a join, an UPDATE or a nested filter.
 *
 * Every query using them must select FROM "orders" without an alias.
 */
const O = {
  id: sql.raw('"orders"."id"'),
  status: sql.raw('"orders"."status"'),
  paymentStatus: sql.raw('"orders"."payment_status"'),
  paymentMethod: sql.raw('"orders"."payment_method"'),
  currency: sql.raw('"orders"."currency"'),
  totalAmount: sql.raw('"orders"."total_amount"'),
};

/** A verified capture: captured transaction for this order's amount and currency. */
export const verifiedCaptureSql = sql<boolean>`(${O.paymentStatus} = 'captured' and exists (
  select 1 from transactions vt
  where vt.order_id = ${O.id}
    and vt.status = 'captured'
    and upper(vt.currency) = upper(${O.currency})
    and abs(vt.amount - ${O.totalAmount}) <= ${sql.raw(String(CAPTURE_AMOUNT_TOLERANCE))}
))`;

/** COD confirmed by the customer flow — an admin status change never counts. */
export const codConfirmedSql = sql<boolean>`(${O.paymentMethod} = 'cod' and exists (
  select 1 from order_status_history ch
  where ch.order_id = ${O.id}
    and ch.to_status = 'confirmed'
    and ch.actor_type <> 'admin'
))`;

/** A refund requested and not yet settled. */
export const refundPendingSql = sql<boolean>`exists (
  select 1 from refunds rp
  where rp.order_id = ${O.id} and rp.status in ('pending', 'initiated', 'processing')
)`;

/** Courier reports a failed delivery or a return-to-origin on this order's shipment. */
export const rtoShipmentSql = sql<boolean>`exists (
  select 1 from shiprocket_orders rs
  where rs.order_id = ${O.id} and rs.status in ('ndr', 'rto_initiated', 'rto_in_transit', 'rto_delivered')
)`;

/** Payment side permits fulfillment (mirrors isPaymentSettled). */
export const paymentSettledSql = sql<boolean>`(case when ${O.paymentMethod} = 'cod' then ${codConfirmedSql} else ${verifiedCaptureSql} end)`;

export const ORDER_VIEWS = [
  'queue',
  'all',
  'payment_issues',
  'cancelled',
  'in_transit',
  'delivered',
  'returns_rto',
  'delivered_today',
  'cod_to_collect',
] as const;
export type OrderView = (typeof ORDER_VIEWS)[number];

export const QUEUE_STAGES = {
  to_process: ['confirmed'],
  processing: ['processing', 'packed'],
  ready_to_ship: ['ready_to_ship'],
} as const satisfies Record<string, readonly string[]>;
export type QueueStage = keyof typeof QUEUE_STAGES;

export function isOrderView(v: unknown): v is OrderView {
  return typeof v === 'string' && (ORDER_VIEWS as readonly string[]).includes(v);
}
export function isQueueStage(v: unknown): v is QueueStage {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(QUEUE_STAGES, v);
}

/** The business day boundary. Khilona Junction trades in India: IST, UTC+05:30, no DST. */
export const BUSINESS_TIMEZONE = 'Asia/Kolkata';
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Start of the current IST calendar day, as an absolute instant. */
export function istDayStart(now: Date = new Date()): Date {
  const shifted = now.getTime() + IST_OFFSET_MS;
  return new Date(Math.floor(shifted / DAY_MS) * DAY_MS - IST_OFFSET_MS);
}

/**
 * `YYYY-MM-DD` filter dates are IST calendar days. `from` is inclusive from the
 * day's start; `to` is inclusive through the day's end — the old filter used
 * `new Date('2026-10-17')` (UTC midnight) as an upper bound, which dropped
 * every order placed after 05:30 IST on the chosen end day.
 */
export function parseIstDateBound(value: string | undefined, bound: 'from' | 'to'): Date | undefined {
  if (!value) return undefined;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? undefined : d;
  }
  const utcMidnight = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const start = utcMidnight - IST_OFFSET_MS;
  return new Date(bound === 'from' ? start : start + DAY_MS - 1);
}

/**
 * A timestamp parameter for raw `sql` fragments. A bare Date has no column to
 * map it, and postgres.js rejects an untyped Date parameter outright, so pass
 * an ISO string with an explicit cast.
 */
export function ts(d: Date) {
  return sql`${d.toISOString()}::timestamptz`;
}

/** Delivered (history row) on or after `since`. */
export function deliveredSinceSql(since: Date) {
  return sql<boolean>`exists (
    select 1 from order_status_history dh
    where dh.order_id = ${O.id}
      and dh.to_status = 'delivered'
      and dh.created_at >= ${ts(since)}
  )`;
}

/** The WHERE fragment for a view (and an optional queue stage). */
export function viewCondition(view: OrderView, stage?: QueueStage, now: Date = new Date()): SQL | undefined {
  switch (view) {
    case 'queue': {
      const statuses = stage ? [...QUEUE_STAGES[stage]] : [...QUEUE_STATUSES];
      return and(inArray(orders.status, statuses), paymentSettledSql);
    }
    case 'payment_issues':
      return and(notInArray(orders.status, [...CLOSED_STATUSES]), sql`not ${paymentSettledSql}`);
    case 'cancelled':
      return inArray(orders.status, [...CANCELLED_VIEW_STATUSES]);
    case 'in_transit':
      return and(inArray(orders.status, [...IN_TRANSIT_STATUSES]), paymentSettledSql);
    case 'delivered':
      return inArray(orders.status, [...DELIVERED_STATUSES]);
    case 'returns_rto':
      return or(inArray(orders.status, [...POST_DELIVERY_STATUSES]), rtoShipmentSql);
    case 'delivered_today':
      return and(inArray(orders.status, [...DELIVERED_STATUSES]), deliveredSinceSql(istDayStart(now)));
    case 'cod_to_collect':
      return and(
        inArray(orders.status, [...QUEUE_STATUSES, ...IN_TRANSIT_STATUSES]),
        codConfirmedSql,
        sql`${orders.paymentStatus} <> 'captured'`,
      );
    case 'all':
    default:
      return undefined;
  }
}
