import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { createDatabase, orderItems, orders, productVariants, products } from '@repo/db';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class OrdersRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  create(d: typeof orders.$inferInsert) { return this.db.insert(orders).values(d).returning(); }
  addItems(items: (typeof orderItems.$inferInsert)[]) { return this.db.insert(orderItems).values(items).returning(); }
  findById(id: string) { return this.db.select().from(orders).where(eq(orders.id, id)).limit(1); }
  findByNumber(num: string) { return this.db.select().from(orders).where(eq(orders.orderNumber, num)).limit(1); }
  findByIdempotency(key: string) { return this.db.select().from(orders).where(eq(orders.idempotencyKey, key)).limit(1); }
  listByUser(userId: string, limit: number, offset: number) { return this.db.select().from(orders).where(eq(orders.userId, userId)).orderBy(desc(orders.createdAt)).limit(limit).offset(offset); }
  listAll(limit: number, offset: number) { return this.db.select().from(orders).orderBy(desc(orders.createdAt)).limit(limit).offset(offset); }
  getItems(orderId: string) { return this.db.select().from(orderItems).where(eq(orderItems.orderId, orderId)); }
  update(id: string, d: Partial<typeof orders.$inferInsert>) { return this.db.update(orders).set({ ...d, updatedAt: new Date() }).where(eq(orders.id, id)).returning(); }
  getVariant(id: string) { return this.db.select({ variant: productVariants, product: products }).from(productVariants).innerJoin(products, eq(productVariants.productId, products.id)).where(eq(productVariants.id, id)).limit(1); }
  countOrders() { return this.db.select().from(orders); }
}
