import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import {
  createDatabase,
  creditNotes,
  exchanges,
  orderItems,
  orders,
  refunds,
  returnItems,
  returns,
  users,
  type DbTransaction,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class ReturnsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() {
    return this.drizzle.db;
  }

  findByOrder(orderId: string) {
    return this.db.select().from(returns).where(eq(returns.orderId, orderId));
  }

  findOpenByOrder(orderId: string) {
    return this.db
      .select()
      .from(returns)
      .where(
        and(
          eq(returns.orderId, orderId),
          inArray(returns.status, [
            'requested',
            'approved',
            'picked_up',
            'received',
            'qc_passed',
            'qc_failed',
            'exchange_pending',
          ]),
        ),
      );
  }

  create(data: typeof returns.$inferInsert) {
    return this.db.insert(returns).values(data).returning();
  }

  addItems(items: (typeof returnItems.$inferInsert)[]) {
    return this.db.insert(returnItems).values(items).returning();
  }

  findById(id: string) {
    return this.db.select().from(returns).where(eq(returns.id, id)).limit(1);
  }

  listByUser(userId: string, limit: number, offset: number) {
    return this.db
      .select({ ret: returns, order: orders })
      .from(returns)
      .innerJoin(orders, eq(returns.orderId, orders.id))
      .where(eq(returns.userId, userId))
      .orderBy(desc(returns.createdAt))
      .limit(limit)
      .offset(offset);
  }

  countByUser(userId: string) {
    return this.db.select({ count: sql<number>`count(*)::int` }).from(returns).where(eq(returns.userId, userId));
  }

  async listAdmin(params: {
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const page = params.page ?? 1;
    const limit = Math.min(params.limit ?? 20, 100);
    const offset = (page - 1) * limit;
    const conditions = [];
    if (params.status) conditions.push(eq(returns.status, params.status));
    if (params.search) {
      const q = `%${params.search}%`;
      conditions.push(or(ilike(returns.returnNumber, q), ilike(orders.orderNumber, q), ilike(users.email, q)));
    }
    const whereClause = conditions.length ? and(...conditions) : undefined;

    const rows = await this.db
      .select({
        ret: returns,
        orderNumber: orders.orderNumber,
        totalAmount: orders.totalAmount,
        customerEmail: users.email,
        customerFirstName: users.firstName,
        customerLastName: users.lastName,
        guestEmail: orders.guestEmail,
      })
      .from(returns)
      .innerJoin(orders, eq(returns.orderId, orders.id))
      .leftJoin(users, eq(returns.userId, users.id))
      .where(whereClause)
      .orderBy(desc(returns.createdAt))
      .limit(limit)
      .offset(offset);

    const [countRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(returns)
      .innerJoin(orders, eq(returns.orderId, orders.id))
      .leftJoin(users, eq(returns.userId, users.id))
      .where(whereClause);

    return { rows, total: countRow?.count ?? 0, page, limit };
  }

  getDashboardSummary() {
    return this.db
      .select({
        requested: sql<number>`count(*) filter (where ${returns.status} = 'requested')::int`,
        approved: sql<number>`count(*) filter (where ${returns.status} = 'approved')::int`,
        inTransit: sql<number>`count(*) filter (where ${returns.status} in ('picked_up', 'received'))::int`,
        qcPending: sql<number>`count(*) filter (where ${returns.status} = 'received')::int`,
        refunded: sql<number>`count(*) filter (where ${returns.status} = 'refunded')::int`,
        pendingRefunds: sql<number>`(select count(*)::int from refunds where refunds.status = 'pending')`,
      })
      .from(returns);
  }

  getItems(returnId: string) {
    return this.db
      .select({ item: returnItems, orderItem: orderItems })
      .from(returnItems)
      .innerJoin(orderItems, eq(returnItems.orderItemId, orderItems.id))
      .where(eq(returnItems.returnId, returnId));
  }

  updateReturn(id: string, data: Partial<typeof returns.$inferInsert>) {
    return this.db.update(returns).set({ ...data, updatedAt: new Date() }).where(eq(returns.id, id)).returning();
  }

  updateReturnItem(id: string, data: Partial<typeof returnItems.$inferInsert>) {
    return this.db
      .update(returnItems)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(returnItems.id, id))
      .returning();
  }

  returnedQtyByOrderItem(orderId: string) {
    return this.db
      .select({
        orderItemId: returnItems.orderItemId,
        qty: sql<number>`coalesce(sum(${returnItems.quantity}), 0)::int`,
      })
      .from(returnItems)
      .innerJoin(returns, eq(returnItems.returnId, returns.id))
      .where(
        and(
          eq(returns.orderId, orderId),
          inArray(returns.status, [
            'requested',
            'approved',
            'picked_up',
            'received',
            'qc_passed',
            'qc_failed',
            'refunded',
            'exchange_pending',
          ]),
        ),
      )
      .groupBy(returnItems.orderItemId);
  }

  incrementOrderItemReturned(orderItemId: string, qty: number) {
    return this.db
      .update(orderItems)
      .set({
        returnedQuantity: sql`${orderItems.returnedQuantity} + ${qty}`,
        updatedAt: new Date(),
      })
      .where(eq(orderItems.id, orderItemId));
  }

  incrementOrderItemRefunded(orderItemId: string, qty: number) {
    return this.db
      .update(orderItems)
      .set({
        refundedQuantity: sql`${orderItems.refundedQuantity} + ${qty}`,
        updatedAt: new Date(),
      })
      .where(eq(orderItems.id, orderItemId));
  }

  findRefundByReturn(returnId: string) {
    return this.db.select().from(refunds).where(eq(refunds.returnId, returnId)).limit(1);
  }

  listRefundsByUser(userId: string, limit: number, offset: number) {
    return this.db
      .select({ refund: refunds, order: orders })
      .from(refunds)
      .innerJoin(orders, eq(refunds.orderId, orders.id))
      .where(eq(orders.userId, userId))
      .orderBy(desc(refunds.createdAt))
      .limit(limit)
      .offset(offset);
  }

  listRefundsAdmin(limit = 50, offset = 0) {
    return this.db
      .select({ refund: refunds, order: orders })
      .from(refunds)
      .innerJoin(orders, eq(refunds.orderId, orders.id))
      .orderBy(desc(refunds.createdAt))
      .limit(limit)
      .offset(offset);
  }

  findRefundById(id: string) {
    return this.db
      .select({ refund: refunds, order: orders })
      .from(refunds)
      .innerJoin(orders, eq(refunds.orderId, orders.id))
      .where(eq(refunds.id, id))
      .limit(1);
  }

  createRefund(data: typeof refunds.$inferInsert, tx?: DbTransaction) {
    return (tx ?? this.db).insert(refunds).values(data).returning();
  }

  updateRefund(id: string, data: Partial<typeof refunds.$inferInsert>) {
    return this.db.update(refunds).set({ ...data, updatedAt: new Date() }).where(eq(refunds.id, id)).returning();
  }

  createExchange(data: typeof exchanges.$inferInsert) {
    return this.db.insert(exchanges).values(data).returning();
  }

  listExchangesByReturn(returnId: string) {
    return this.db.select().from(exchanges).where(eq(exchanges.returnId, returnId));
  }

  createCreditNote(data: typeof creditNotes.$inferInsert) {
    return this.db.insert(creditNotes).values(data).returning();
  }

  findCreditNoteByRefund(refundId: string) {
    return this.db.select().from(creditNotes).where(eq(creditNotes.refundId, refundId)).limit(1);
  }

  findCreditNoteById(id: string) {
    return this.db.select().from(creditNotes).where(eq(creditNotes.id, id)).limit(1);
  }

  countRefunds() {
    return this.db.select({ count: sql<number>`count(*)::int` }).from(refunds);
  }

  countCreditNotes() {
    return this.db.select({ count: sql<number>`count(*)::int` }).from(creditNotes);
  }

  /**
   * Includes 'pending' refunds (not just processed/completed) so a refund
   * that is mid-flight — provider call not yet returned — is already
   * counted against the order's remaining refundable balance. Combined with
   * processRefund() taking a Postgres advisory lock on the order id around
   * the read-then-insert in RefundEngineService, this closes the race where
   * two concurrent refund requests both read "nothing refunded yet" before
   * either's row exists.
   */
  sumRefundedForOrder(orderId: string, tx?: DbTransaction) {
    return (tx ?? this.db)
      .select({
        total: sql<string>`coalesce(sum(${refunds.amount}) filter (where ${refunds.status} in ('processed', 'completed', 'pending')), 0)`,
      })
      .from(refunds)
      .where(eq(refunds.orderId, orderId));
  }
}
