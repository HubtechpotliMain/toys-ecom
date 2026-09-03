import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, ilike, inArray, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import {
  createDatabase,
  inventory,
  orderItems,
  orders,
  products,
  productVariants,
  reservedStock,
  stockHistory,
  type DbTransaction,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

export interface InventoryListParams {
  q?: string;
  warehouseId?: string;
  lowStock?: boolean;
  outOfStock?: boolean;
  page?: number;
  limit?: number;
}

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

  listEnriched(params: InventoryListParams) {
    const page = params.page ?? 1;
    const limit = Math.min(params.limit ?? 50, 100);
    const offset = (page - 1) * limit;
    const search = params.q?.trim();

    const conditions = [];
    if (search) {
      conditions.push(
        or(
          ilike(productVariants.sku, `%${search}%`),
          ilike(products.name, `%${search}%`),
          ilike(productVariants.barcode, `%${search}%`),
        ),
      );
    }
    if (params.lowStock) {
      conditions.push(
        sql`${inventory.quantity} - ${inventory.reservedQuantity} <= ${inventory.lowStockThreshold} AND ${inventory.quantity} - ${inventory.reservedQuantity} > 0`,
      );
    }
    if (params.outOfStock) {
      conditions.push(sql`${inventory.quantity} - ${inventory.reservedQuantity} <= 0`);
    }

    const whereClause = conditions.length ? and(...conditions) : undefined;

    const rowsQuery = this.db
      .select({
        id: inventory.id,
        variantId: inventory.variantId,
        warehouseId: inventory.warehouseId,
        sku: productVariants.sku,
        productName: products.name,
        barcode: productVariants.barcode,
        quantity: inventory.quantity,
        reservedQuantity: inventory.reservedQuantity,
        lowStockThreshold: inventory.lowStockThreshold,
        version: inventory.version,
        updatedAt: inventory.updatedAt,
        available: sql<number>`${inventory.quantity} - ${inventory.reservedQuantity}`,
      })
      .from(inventory)
      .innerJoin(productVariants, eq(inventory.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(whereClause)
      .orderBy(desc(inventory.updatedAt))
      .limit(limit)
      .offset(offset);

    const countQuery = this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(inventory)
      .innerJoin(productVariants, eq(inventory.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(whereClause);

    return Promise.all([rowsQuery, countQuery]);
  }

  create(d: typeof inventory.$inferInsert) { return this.db.insert(inventory).values(d).returning(); }
  update(id: string, d: Partial<typeof inventory.$inferInsert>, expectedVersion?: number) {
    const conditions = [eq(inventory.id, id)];
    if (expectedVersion !== undefined) {
      conditions.push(eq(inventory.version, expectedVersion));
    }
    return this.db.update(inventory).set(d).where(and(...conditions)).returning();
  }
  addHistory(d: typeof stockHistory.$inferInsert) { return this.db.insert(stockHistory).values(d).returning(); }
  getHistory(variantId: string, limit = 50) { return this.db.select().from(stockHistory).where(eq(stockHistory.variantId, variantId)).orderBy(desc(stockHistory.createdAt)).limit(limit); }

  getDashboardSummary() {
    return this.db
      .select({
        totalSkus: sql<number>`count(*)::int`,
        totalAvailable: sql<number>`coalesce(sum(${inventory.quantity} - ${inventory.reservedQuantity}), 0)::int`,
        totalReserved: sql<number>`coalesce(sum(${inventory.reservedQuantity}), 0)::int`,
        lowStockCount: sql<number>`count(*) filter (where ${inventory.quantity} - ${inventory.reservedQuantity} <= ${inventory.lowStockThreshold} and ${inventory.quantity} - ${inventory.reservedQuantity} > 0)::int`,
        outOfStockCount: sql<number>`count(*) filter (where ${inventory.quantity} - ${inventory.reservedQuantity} <= 0)::int`,
      })
      .from(inventory);
  }

  createReservation(d: typeof reservedStock.$inferInsert, tx?: DbTransaction) {
    return (tx ?? this.db).insert(reservedStock).values(d).returning();
  }

  findReservationsByOrder(orderId: string) {
    return this.db.select().from(reservedStock).where(eq(reservedStock.orderId, orderId));
  }

  deleteReservationsByOrder(orderId: string) {
    return this.db.delete(reservedStock).where(eq(reservedStock.orderId, orderId));
  }

  /**
   * Atomically claim an order's reservations: deletes them and returns exactly
   * the rows this call removed.
   *
   * Releasing used to be select-then-release-then-delete, which is a TOCTOU
   * race. Two failure signals for the same order arriving together — a
   * PAYMENT_FAILED webhook alongside a USER_DROPPED one, or the expiry sweeper
   * firing while a failure webhook is in flight — both read the same rows and
   * both called releaseStock, handing the same units back to the pool twice.
   * That inflates available stock and oversells. DELETE ... RETURNING is
   * serialized per row by Postgres, so only one caller ever receives them.
   */
  claimReservationsByOrder(orderId: string) {
    return this.db.delete(reservedStock).where(eq(reservedStock.orderId, orderId)).returning();
  }

  findExpiredReservations(before: Date) {
    return this.db.select().from(reservedStock).where(lt(reservedStock.expiresAt, before));
  }

  /**
   * Records that this order's reserved units became a sale. Read back by
   * {@link claimStockRestore} to decide whether a cancellation must restock.
   */
  markStockCommitted(orderId: string, tx?: DbTransaction) {
    return (tx ?? this.db)
      .update(orders)
      .set({ stockCommittedAt: new Date() })
      .where(and(eq(orders.id, orderId), isNull(orders.stockCommittedAt)));
  }

  /**
   * Atomically claim the right to restock a committed order, mirroring
   * `claimReservationsByOrder`'s claim-first rule for the other half of the
   * problem.
   *
   * A confirmed order has no reservation rows left — `commitForOrder` already
   * consumed them — so the release path finds nothing and returns nothing to
   * stock. Restocking from `order_items` instead is correct but not naturally
   * idempotent: a double cancel, or a cancel racing an admin cancel, would
   * credit the same units twice and oversell.
   *
   * The conditional UPDATE is the serialization point. Postgres locks the row,
   * re-evaluates the WHERE against the committed value, and only one caller
   * gets a row back. Everyone else gets zero rows and does nothing.
   */
  claimStockRestore(orderId: string) {
    return this.db
      .update(orders)
      .set({ stockRestoredAt: new Date() })
      .where(
        and(
          eq(orders.id, orderId),
          isNotNull(orders.stockCommittedAt),
          isNull(orders.stockRestoredAt),
        ),
      )
      .returning({ id: orders.id });
  }

  /** Line items for a committed order, used to compute what to put back. */
  getOrderItemsForRestock(orderId: string) {
    return this.db
      .select({ variantId: orderItems.variantId, quantity: orderItems.quantity })
      .from(orderItems)
      .where(eq(orderItems.orderId, orderId));
  }

  updateSettings(variantId: string, patch: { lowStockThreshold?: number }) {
    const values: Partial<typeof inventory.$inferInsert> = { updatedAt: new Date() };
    if (patch.lowStockThreshold !== undefined) {
      values.lowStockThreshold = patch.lowStockThreshold;
    }
    return this.db
      .update(inventory)
      .set(values)
      .where(eq(inventory.variantId, variantId))
      .returning();
  }
}
