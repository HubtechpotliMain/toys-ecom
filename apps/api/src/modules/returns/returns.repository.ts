import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, ilike, inArray, sql } from 'drizzle-orm';
import {
  createDatabase,
  orderItems,
  orders,
  refunds,
  returnItems,
  returns,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class ReturnsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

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
          inArray(returns.status, ['requested', 'approved', 'picked_up', 'received']),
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
    return this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(returns)
      .where(eq(returns.userId, userId));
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

  returnedQtyByOrderItem(orderId: string) {
    return this.db
      .select({
        orderItemId: returnItems.orderItemId,
        qty: sql<number>`coalesce(sum(${returnItems.quantity}), 0)::int`,
      })
      .from(returnItems)
      .innerJoin(returns, eq(returnItems.returnId, returns.id))
      .where(and(eq(returns.orderId, orderId), inArray(returns.status, ['requested', 'approved', 'picked_up', 'received', 'refunded'])))
      .groupBy(returnItems.orderItemId);
  }

  findRefundByReturn(returnId: string) {
    return this.db
      .select({ refund: refunds, ret: returns })
      .from(returns)
      .leftJoin(refunds, eq(refunds.orderId, returns.orderId))
      .where(eq(returns.id, returnId))
      .limit(1);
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

  findRefundById(id: string) {
    return this.db
      .select({ refund: refunds, order: orders })
      .from(refunds)
      .innerJoin(orders, eq(refunds.orderId, orders.id))
      .where(eq(refunds.id, id))
      .limit(1);
  }

  createRefund(data: typeof refunds.$inferInsert) {
    return this.db.insert(refunds).values(data).returning();
  }
}
