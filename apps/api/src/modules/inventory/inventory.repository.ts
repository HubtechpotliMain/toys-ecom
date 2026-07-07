import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, lt } from 'drizzle-orm';
import { createDatabase, inventory, reservedStock, stockHistory } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class InventoryRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  findByVariant(variantId: string) { return this.db.select().from(inventory).where(eq(inventory.variantId, variantId)).limit(1); }
  findByVariants(variantIds: string[]) {
    if (!variantIds.length) return Promise.resolve([]);
    return this.db.select().from(inventory).where(inArray(inventory.variantId, variantIds));
  }
  listAll() { return this.db.select().from(inventory); }
  create(d: typeof inventory.$inferInsert) { return this.db.insert(inventory).values(d).returning(); }
  update(id: string, d: Partial<typeof inventory.$inferInsert>) { return this.db.update(inventory).set(d).where(eq(inventory.id, id)).returning(); }
  addHistory(d: typeof stockHistory.$inferInsert) { return this.db.insert(stockHistory).values(d).returning(); }
  getHistory(variantId: string, limit = 50) { return this.db.select().from(stockHistory).where(eq(stockHistory.variantId, variantId)).orderBy(desc(stockHistory.createdAt)).limit(limit); }

  createReservation(d: typeof reservedStock.$inferInsert) {
    return this.db.insert(reservedStock).values(d).returning();
  }

  findReservationsByOrder(orderId: string) {
    return this.db.select().from(reservedStock).where(eq(reservedStock.orderId, orderId));
  }

  deleteReservationsByOrder(orderId: string) {
    return this.db.delete(reservedStock).where(eq(reservedStock.orderId, orderId));
  }

  findExpiredReservations(before: Date) {
    return this.db.select().from(reservedStock).where(lt(reservedStock.expiresAt, before));
  }
}
