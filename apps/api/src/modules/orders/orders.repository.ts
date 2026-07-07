import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, ilike, inArray, sql } from 'drizzle-orm';
import { createDatabase, orderItems, orderStatusHistory, orders, productVariants, products } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

export interface OrderListQuery {
  status?: string;
  search?: string;
  sort?: 'newest' | 'oldest';
  page?: number;
  limit?: number;
}

@Injectable()
export class OrdersRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  create(d: typeof orders.$inferInsert) { return this.db.insert(orders).values(d).returning(); }
  addItems(items: (typeof orderItems.$inferInsert)[]) { return this.db.insert(orderItems).values(items).returning(); }
  findById(id: string) { return this.db.select().from(orders).where(eq(orders.id, id)).limit(1); }
  findByNumber(num: string) { return this.db.select().from(orders).where(eq(orders.orderNumber, num)).limit(1); }
  findByIdempotency(key: string) { return this.db.select().from(orders).where(eq(orders.idempotencyKey, key)).limit(1); }

  listByUser(userId: string, limit: number, offset: number, query: OrderListQuery = {}) {
    const conditions = [eq(orders.userId, userId)];
    if (query.status) conditions.push(eq(orders.status, query.status));
    if (query.search) conditions.push(ilike(orders.orderNumber, `%${query.search}%`));
    const orderBy = query.sort === 'oldest' ? asc(orders.createdAt) : desc(orders.createdAt);
    return this.db
      .select()
      .from(orders)
      .where(and(...conditions))
      .orderBy(orderBy)
      .limit(limit)
      .offset(offset);
  }

  countByUser(userId: string, status?: string) {
    const conditions = [eq(orders.userId, userId)];
    if (status) conditions.push(eq(orders.status, status));
    return this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(orders)
      .where(and(...conditions));
  }

  listAll(limit: number, offset: number) { return this.db.select().from(orders).orderBy(desc(orders.createdAt)).limit(limit).offset(offset); }
  getItems(orderId: string) { return this.db.select().from(orderItems).where(eq(orderItems.orderId, orderId)); }
  update(id: string, d: Partial<typeof orders.$inferInsert>) { return this.db.update(orders).set({ ...d, updatedAt: new Date() }).where(eq(orders.id, id)).returning(); }
  getVariant(id: string) { return this.db.select({ variant: productVariants, product: products }).from(productVariants).innerJoin(products, eq(productVariants.productId, products.id)).where(eq(productVariants.id, id)).limit(1); }
  getVariants(ids: string[]) {
    if (!ids.length) return Promise.resolve([]);
    return this.db
      .select({ variant: productVariants, product: products })
      .from(productVariants)
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(inArray(productVariants.id, ids));
  }

  countAll() {
    return this.db.select({ count: sql<number>`count(*)::int` }).from(orders);
  }
  addStatusHistory(d: typeof orderStatusHistory.$inferInsert) {
    return this.db.insert(orderStatusHistory).values(d).returning();
  }
  getStatusHistory(orderId: string) {
    return this.db.select().from(orderStatusHistory).where(eq(orderStatusHistory.orderId, orderId)).orderBy(desc(orderStatusHistory.createdAt));
  }
}
