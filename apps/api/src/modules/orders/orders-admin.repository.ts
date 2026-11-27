import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from 'drizzle-orm';
import { createDatabase, orders, refunds, shiprocketOrders, transactions, users, type DbTransaction } from '@repo/database';
import { DRIZZLE } from '../../common/constants';
import { DELIVERED_STATUSES, IN_TRANSIT_STATUSES } from './fulfillment/order-fulfillment-policy';
import {
  codConfirmedSql,
  deliveredSinceSql,
  istDayStart,
  parseIstDateBound,
  ts,
  paymentSettledSql,
  verifiedCaptureSql,
  refundPendingSql,
  viewCondition,
  type OrderView,
  type QueueStage,
} from './fulfillment/order-views.sql';

export type AdminOrderSort =
  | 'newest'
  | 'oldest'
  | 'total_asc'
  | 'total_desc'
  | 'number_asc'
  | 'number_desc'
  | 'status_asc'
  | 'status_desc';

/**
 * Always the qualified outer column: Drizzle renders a single-table select's
 * columns unqualified, which would bind a correlated subquery to its own table.
 */
const ORDER_ID = sql.raw('"orders"."id"');

export interface AdminOrderQuery {
  view?: OrderView;
  stage?: QueueStage;
  status?: string;
  paymentStatus?: string;
  paymentMethod?: string;
  fulfillmentStatus?: string;
  shipmentStatus?: string;
  /** Live courier_shipments booking: partner key (manual) / normalized status. */
  courierPartner?: string;
  courierStatus?: string;
  /**
   * Server-set, never from the client: read courier_shipments only while
   * manual_shipping.enabled is on, so a database where 0093/0099 never ran
   * (the journal-watermark hazard) keeps the orders list working with it off.
   */
  includeCourier?: boolean;
  warehouseId?: string;
  channel?: string;
  search?: string;
  fromDate?: string;
  toDate?: string;
  sort?: AdminOrderSort;
  page?: number;
  limit?: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Read side of the admin Orders screen.
 *
 * Every query here selects the payment evidence from order-views.sql.ts, so the
 * list, the tab counts, the cards and the CSV all classify an order by the same
 * rule the write paths enforce.
 */
@Injectable()
export class OrdersAdminRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() {
    return this.drizzle.db;
  }

  /** Filters other than the view — shared by the list and the tab counts. */
  private baseConditions(query: AdminOrderQuery): SQL[] {
    const conditions: SQL[] = [];
    if (query.status) conditions.push(eq(orders.status, query.status));
    if (query.paymentStatus) conditions.push(eq(orders.paymentStatus, query.paymentStatus));
    if (query.paymentMethod) conditions.push(eq(orders.paymentMethod, query.paymentMethod));
    if (query.fulfillmentStatus) conditions.push(eq(orders.fulfillmentStatus, query.fulfillmentStatus));
    if (query.shipmentStatus) {
      conditions.push(
        query.shipmentStatus === 'none'
          ? sql`not exists (select 1 from shiprocket_orders so where so.order_id = ${orders.id} and so.shiprocket_shipment_id is not null)`
          : sql`exists (select 1 from shiprocket_orders so where so.order_id = ${orders.id} and so.status = ${query.shipmentStatus})`,
      );
    }
    if (query.includeCourier && query.courierPartner) {
      conditions.push(sql`exists (select 1 from courier_shipments cp where cp.order_id = ${ORDER_ID} and cp.status not in ('CANCELLED', 'FAILED') and cp.carrier_id = ${query.courierPartner})`);
    }
    if (query.includeCourier && query.courierStatus) {
      conditions.push(sql`exists (select 1 from courier_shipments cs where cs.order_id = ${ORDER_ID} and cs.status = ${query.courierStatus})`);
    }
    if (query.warehouseId) conditions.push(eq(orders.warehouseId, query.warehouseId));
    if (query.channel) conditions.push(eq(orders.channel, query.channel));
    const from = parseIstDateBound(query.fromDate, 'from');
    const to = parseIstDateBound(query.toDate, 'to');
    if (from) conditions.push(gte(orders.createdAt, from));
    if (to) conditions.push(lte(orders.createdAt, to));
    const raw = query.search?.trim();
    if (raw) {
      const q = `%${raw.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
      const digits = raw.replace(/\D/g, '');
      const matchers: SQL[] = [
        ilike(orders.orderNumber, q),
        ilike(orders.guestPhone, q),
        ilike(users.email, q),
        ilike(users.phone, q),
        ilike(users.firstName, q),
        ilike(users.lastName, q),
        sql`(${users.firstName} || ' ' || coalesce(${users.lastName}, '')) ilike ${q}`,
        sql`${orders.shippingAddress}->>'fullName' ilike ${q}`,
        sql`${orders.shippingAddress}->>'email' ilike ${q}`,
        // AWB / tracking number on legacy Shiprocket shipments.
        sql`exists (select 1 from shiprocket_orders sx where sx.order_id = ${ORDER_ID} and sx.awb_code ilike ${q})`,
      ];
      // …and on courier bookings (manual, Amazon) while manual shipping is on.
      if (query.includeCourier) {
        matchers.push(sql`exists (select 1 from courier_shipments cx where cx.order_id = ${ORDER_ID} and cx.tracking_id ilike ${q})`);
      }
      // Phones are stored as 10 digits; "+91 98765 43210" should still match.
      if (digits.length >= 4) {
        const d = `%${digits.slice(-10)}%`;
        matchers.push(ilike(orders.guestPhone, d), ilike(users.phone, d), sql`${orders.shippingAddress}->>'phone' ilike ${d}`);
      }
      conditions.push(or(...matchers)!);
    }
    return conditions;
  }

  private where(query: AdminOrderQuery): SQL | undefined {
    const conditions = this.baseConditions(query);
    const view = query.view ? viewCondition(query.view, query.stage) : undefined;
    if (view) conditions.push(view);
    return conditions.length ? and(...conditions) : undefined;
  }

  private orderBy(sort: AdminOrderSort | undefined) {
    switch (sort) {
      case 'oldest':
        return [asc(orders.createdAt), asc(orders.id)];
      case 'total_asc':
        return [asc(orders.totalAmount), desc(orders.createdAt)];
      case 'total_desc':
        return [desc(orders.totalAmount), desc(orders.createdAt)];
      case 'number_asc':
        return [asc(orders.orderNumber)];
      case 'number_desc':
        return [desc(orders.orderNumber)];
      case 'status_asc':
        return [asc(orders.status), desc(orders.createdAt)];
      case 'status_desc':
        return [desc(orders.status), desc(orders.createdAt)];
      default:
        return [desc(orders.createdAt), desc(orders.id)];
    }
  }

  private rowSelection(includeCourier = false) {
    return {
      id: orders.id,
      orderNumber: orders.orderNumber,
      status: orders.status,
      paymentStatus: orders.paymentStatus,
      fulfillmentStatus: orders.fulfillmentStatus,
      paymentMethod: orders.paymentMethod,
      totalAmount: orders.totalAmount,
      codFee: orders.codFee,
      currency: orders.currency,
      warehouseId: orders.warehouseId,
      channel: orders.channel,
      createdAt: orders.createdAt,
      guestPhone: orders.guestPhone,
      userId: orders.userId,
      shippingName: sql<string | null>`${orders.shippingAddress}->>'fullName'`,
      shippingPhone: sql<string | null>`${orders.shippingAddress}->>'phone'`,
      shippingCity: sql<string | null>`${orders.shippingAddress}->>'city'`,
      customerFirstName: users.firstName,
      customerLastName: users.lastName,
      customerEmail: users.email,
      customerPhone: users.phone,
      itemCount: sql<number>`(select count(*)::int from order_items oi where oi.order_id = ${sql.raw('"orders"."id"')})`,
      unitCount: sql<number>`(select coalesce(sum(oi.quantity), 0)::int from order_items oi where oi.order_id = ${sql.raw('"orders"."id"')})`,
      verifiedCapture: verifiedCaptureSql,
      codConfirmed: codConfirmedSql,
      refundPending: refundPendingSql,
      shiprocketShipmentId: shiprocketOrders.shiprocketShipmentId,
      awbCode: shiprocketOrders.awbCode,
      labelUrl: shiprocketOrders.labelUrl,
      shipmentStatus: shiprocketOrders.status,
      courierName: shiprocketOrders.courierName,
      // The live courier_shipments booking (manual or Amazon), as one JSON value.
      courierShipment: includeCourier ? sql<{ provider: string; status: string; trackingId: string | null; carrierName: string | null; carrierId: string | null } | null>`(
        select json_build_object('provider', lc.provider, 'status', lc.status, 'trackingId', lc.tracking_id, 'carrierName', lc.carrier_name, 'carrierId', lc.carrier_id)
        from courier_shipments lc where lc.order_id = ${ORDER_ID} and lc.status not in ('CANCELLED', 'FAILED')
        order by lc.created_at desc limit 1)` : sql<null>`null`,
    };
  }

  async list(query: AdminOrderQuery) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(Math.max(1, query.limit ?? 25), 100);
    const whereClause = this.where(query);

    const rows = await this.db
      .select(this.rowSelection(query.includeCourier))
      .from(orders)
      .leftJoin(users, eq(orders.userId, users.id))
      .leftJoin(shiprocketOrders, eq(shiprocketOrders.orderId, orders.id))
      .where(whereClause)
      .orderBy(...this.orderBy(query.sort))
      .limit(limit)
      .offset((page - 1) * limit);

    const [countRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(orders)
      .leftJoin(users, eq(orders.userId, users.id))
      .where(whereClause);

    return { rows, total: countRow?.count ?? 0, page, limit };
  }

  /** Tab badges: counts per view under the active filters (view itself excluded). */
  async tabCounts(query: AdminOrderQuery) {
    const base = this.baseConditions(query);
    const [row] = await this.db
      .select({
        queue: sql<number>`count(*) filter (where ${viewCondition('queue')})::int`,
        all: sql<number>`count(*)::int`,
        payment_issues: sql<number>`count(*) filter (where ${viewCondition('payment_issues')})::int`,
        cancelled: sql<number>`count(*) filter (where ${viewCondition('cancelled')})::int`,
        to_process: sql<number>`count(*) filter (where ${viewCondition('queue', 'to_process')})::int`,
        processing: sql<number>`count(*) filter (where ${viewCondition('queue', 'processing')})::int`,
        ready_to_ship: sql<number>`count(*) filter (where ${viewCondition('queue', 'ready_to_ship')})::int`,
        in_transit: sql<number>`count(*) filter (where ${viewCondition('in_transit')})::int`,
        delivered: sql<number>`count(*) filter (where ${viewCondition('delivered')})::int`,
        returns_rto: sql<number>`count(*) filter (where ${viewCondition('returns_rto')})::int`,
      })
      .from(orders)
      .leftJoin(users, eq(orders.userId, users.id))
      .where(base.length ? and(...base) : undefined);
    return (
      row ?? {
        queue: 0, all: 0, payment_issues: 0, cancelled: 0, to_process: 0, processing: 0,
        ready_to_ship: 0, in_transit: 0, delivered: 0, returns_rto: 0,
      }
    );
  }

  /**
   * Operational cards. Global (not affected by list filters) and computed in
   * one pass. "Today" is the IST calendar day. Money is summed from
   * `total_amount` in INR (the only currency orders are taken in).
   */
  async cards(now: Date = new Date()) {
    const today = istDayStart(now);
    const yesterday = new Date(today.getTime() - DAY_MS);
    const settled = paymentSettledSql;
    const transit = [...IN_TRANSIT_STATUSES];
    const delivered = [...DELIVERED_STATUSES];
    const capturedSince = (since: Date) => sql`exists (
      select 1 from order_status_history ph
      where ph.order_id = ${orders.id} and ph.payment_status_to = 'captured' and ph.created_at >= ${ts(since)}
    )`;
    const capturedBetween = (since: Date, until: Date) => sql`exists (
      select 1 from order_status_history ph
      where ph.order_id = ${orders.id} and ph.payment_status_to = 'captured'
        and ph.created_at >= ${ts(since)} and ph.created_at < ${ts(until)}
    )`;
    const deliveredBetween = (since: Date, until: Date) => sql`exists (
      select 1 from order_status_history dh
      where dh.order_id = ${orders.id} and dh.to_status = 'delivered'
        and dh.created_at >= ${ts(since)} and dh.created_at < ${ts(until)}
    )`;
    const money = (cond: SQL) => sql<string>`coalesce(sum(${orders.totalAmount}) filter (where ${cond}), 0)::text`;
    const count = (cond: SQL) => sql<number>`count(*) filter (where ${cond})::int`;

    const toProcess = sql`${orders.status} = 'confirmed' and ${settled}`;
    const processing = sql`${orders.status} in ('processing', 'packed') and ${settled}`;
    const readyToShip = sql`${orders.status} = 'ready_to_ship' and ${settled}`;
    const inTransit = sql`${inArray(orders.status, transit)} and ${settled}`;
    const deliveredToday = sql`${inArray(orders.status, delivered)} and ${deliveredSinceSql(today)}`;
    const deliveredYesterday = sql`${inArray(orders.status, delivered)} and ${deliveredBetween(yesterday, today)}`;
    const paymentIssues = viewCondition('payment_issues')!;
    const codToCollect = viewCondition('cod_to_collect')!;
    const codUnrecorded = sql`${inArray(orders.status, delivered)} and ${codConfirmedSql} and ${orders.paymentStatus} <> 'captured'`;
    const collectedToday = sql`${verifiedCaptureSql} and ${orders.paymentMethod} <> 'cod' and ${capturedSince(today)}`;
    const collectedYesterday = sql`${verifiedCaptureSql} and ${orders.paymentMethod} <> 'cod' and ${capturedBetween(yesterday, today)}`;
    // COD cash counts as received only once an admin recorded the collection.
    const codCollectedToday = sql`${orders.paymentMethod} = 'cod' and ${orders.paymentStatus} = 'captured' and ${capturedSince(today)}`;
    const codCollectedYesterday = sql`${orders.paymentMethod} = 'cod' and ${orders.paymentStatus} = 'captured' and ${capturedBetween(yesterday, today)}`;

    const [row] = await this.db
      .select({
        toProcessCount: count(toProcess),
        toProcessValue: money(toProcess),
        processingCount: count(processing),
        readyToShipCount: count(readyToShip),
        readyToShipValue: money(readyToShip),
        inTransitCount: count(inTransit),
        inTransitValue: money(inTransit),
        deliveredTodayCount: count(deliveredToday),
        deliveredYesterdayCount: count(deliveredYesterday),
        paymentIssuesCount: count(paymentIssues),
        paymentIssuesValue: money(paymentIssues),
        codToCollectCount: count(codToCollect),
        codToCollectValue: money(codToCollect),
        codUnrecordedCount: count(codUnrecorded),
        codUnrecordedValue: money(codUnrecorded),
        prepaidCollectedToday: money(collectedToday),
        prepaidCollectedYesterday: money(collectedYesterday),
        codCollectedToday: money(codCollectedToday),
        codCollectedYesterday: money(codCollectedYesterday),
        placedToday: count(sql`${orders.createdAt} >= ${ts(today)}`),
      })
      // No WHERE: Payment Issues includes anomalies in any non-closed status
      // (e.g. an unpaid prepaid order that reached "delivered"), and a narrower
      // scan here would make the card disagree with the tab it opens.
      .from(orders);
    return { row, dayStart: today };
  }

  async listForExport(query: AdminOrderQuery, max = 2000) {
    return this.db
      .select(this.rowSelection(query.includeCourier))
      .from(orders)
      .leftJoin(users, eq(orders.userId, users.id))
      .leftJoin(shiprocketOrders, eq(shiprocketOrders.orderId, orders.id))
      .where(this.where(query))
      .orderBy(...this.orderBy(query.sort))
      .limit(Math.min(max, 5000));
  }

  async findForExport(ids: string[]) {
    if (!ids.length) return [];
    return this.db
      .select(this.rowSelection())
      .from(orders)
      .leftJoin(users, eq(orders.userId, users.id))
      .leftJoin(shiprocketOrders, eq(shiprocketOrders.orderId, orders.id))
      .where(inArray(orders.id, ids))
      .orderBy(desc(orders.createdAt));
  }

  /**
   * Marks a delivered, customer-confirmed COD order's cash as received, in one
   * conditional UPDATE. Every rule codCollectionBlocker checks is restated in
   * the WHERE clause, so a concurrent double-submit, a refund or a status
   * change between the check and the write leaves exactly one winner and the
   * rest get [] back. The amount must equal the stored total to the paisa.
   */
  claimCodCollection(orderId: string, amount: number, tx?: DbTransaction) {
    return (tx ?? this.db)
      .update(orders)
      .set({ paymentStatus: 'captured', updatedAt: new Date() })
      .where(
        and(
          eq(orders.id, orderId),
          eq(orders.paymentMethod, 'cod'),
          inArray(orders.paymentStatus, ['pending']),
          inArray(orders.status, [...DELIVERED_STATUSES]),
          codConfirmedSql,
          sql`round(${orders.totalAmount} * 100) = ${Math.round(amount * 100)}`,
        ),
      )
      .returning({ id: orders.id, paymentStatus: orders.paymentStatus });
  }

  /** Fresh evidence for one order — read on every guarded write, never cached. */
  async getPaymentEvidence(orderId: string) {
    const [row] = await this.db
      .select({ verifiedCapture: verifiedCaptureSql, codConfirmed: codConfirmedSql, refundPending: refundPendingSql })
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);
    return {
      verifiedCapture: Boolean(row?.verifiedCapture),
      codConfirmed: Boolean(row?.codConfirmed),
      refundPending: Boolean(row?.refundPending),
    };
  }

  /** Gateway transactions and refunds for the detail page. No session ids or secrets. */
  async getPaymentRecords(orderId: string) {
    const txns = await this.db
      .select({
        id: transactions.id,
        cashfreeOrderId: transactions.cashfreeOrderId,
        cashfreePaymentId: transactions.cashfreePaymentId,
        amount: transactions.amount,
        currency: transactions.currency,
        status: transactions.status,
        paymentMethod: transactions.paymentMethod,
        createdAt: transactions.createdAt,
        updatedAt: transactions.updatedAt,
      })
      .from(transactions)
      .where(eq(transactions.orderId, orderId))
      .orderBy(desc(transactions.createdAt));
    const refundRows = await this.db
      .select({
        id: refunds.id,
        refundNumber: refunds.refundNumber,
        amount: refunds.amount,
        refundType: refunds.refundType,
        refundMethod: refunds.refundMethod,
        status: refunds.status,
        reason: refunds.reason,
        providerRefundId: refunds.providerRefundId,
        processedAt: refunds.processedAt,
        createdAt: refunds.createdAt,
      })
      .from(refunds)
      .where(eq(refunds.orderId, orderId))
      .orderBy(desc(refunds.createdAt));
    return { transactions: txns, refunds: refundRows };
  }
}
