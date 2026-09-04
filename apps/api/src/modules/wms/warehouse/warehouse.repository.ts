import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull, ne, sql } from 'drizzle-orm';
import {
  createDatabase,
  inventoryLocations,
  warehouseLocations,
  warehouses,
  type DbTransaction,
} from '@repo/database';
import { DRIZZLE } from '../../../common/constants';

type Executor = ReturnType<typeof createDatabase>['db'] | DbTransaction;

@Injectable()
export class WarehouseRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() {
    return this.drizzle.db;
  }

  /** Run `fn` in one transaction; every method below accepts the executor it yields. */
  transaction<T>(fn: (tx: DbTransaction) => Promise<T>): Promise<T> {
    return this.db.transaction(fn);
  }

  list(includeInactive = false) {
    const conditions = includeInactive
      ? isNull(warehouses.deletedAt)
      : and(isNull(warehouses.deletedAt), eq(warehouses.isActive, true));
    return this.db
      .select()
      .from(warehouses)
      .where(conditions)
      .orderBy(asc(warehouses.priority), asc(warehouses.name));
  }

  findById(id: string, executor?: Executor) {
    return (executor ?? this.db)
      .select()
      .from(warehouses)
      .where(and(eq(warehouses.id, id), isNull(warehouses.deletedAt)))
      .limit(1);
  }

  /** Same as findById but takes a row lock so two default changes serialise. */
  findByIdForUpdate(id: string, executor: DbTransaction) {
    return executor
      .select()
      .from(warehouses)
      .where(and(eq(warehouses.id, id), isNull(warehouses.deletedAt)))
      .limit(1)
      .for('update');
  }

  findByCode(code: string, executor?: Executor) {
    return (executor ?? this.db).select().from(warehouses).where(eq(warehouses.code, code)).limit(1);
  }

  findDefault(executor?: Executor) {
    return (executor ?? this.db)
      .select()
      .from(warehouses)
      .where(and(eq(warehouses.isDefault, true), isNull(warehouses.deletedAt)))
      .limit(1);
  }

  create(data: typeof warehouses.$inferInsert, executor?: Executor) {
    return (executor ?? this.db).insert(warehouses).values(data).returning();
  }

  update(id: string, data: Partial<typeof warehouses.$inferInsert>, executor?: Executor) {
    return (executor ?? this.db)
      .update(warehouses)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(warehouses.id, id))
      .returning();
  }

  /** Clear the default flag everywhere except `exceptId` (when given). */
  clearDefaultFlag(exceptId?: string, executor?: Executor) {
    const cond = exceptId
      ? and(eq(warehouses.isDefault, true), ne(warehouses.id, exceptId))
      : eq(warehouses.isDefault, true);
    return (executor ?? this.db)
      .update(warehouses)
      .set({ isDefault: false, updatedAt: new Date() })
      .where(cond);
  }

  listLocations(warehouseId: string) {
    return this.db
      .select()
      .from(warehouseLocations)
      .where(and(eq(warehouseLocations.warehouseId, warehouseId), isNull(warehouseLocations.deletedAt)))
      .orderBy(asc(warehouseLocations.locationCode));
  }

  createLocation(data: typeof warehouseLocations.$inferInsert) {
    return this.db.insert(warehouseLocations).values(data).returning();
  }

  getWarehouseStockSummary(warehouseId: string) {
    return this.db
      .select({
        totalSkus: sql<number>`count(*)::int`,
        totalAvailable: sql<number>`coalesce(sum(${inventoryLocations.quantity}), 0)::int`,
        totalReserved: sql<number>`coalesce(sum(${inventoryLocations.reservedQuantity}), 0)::int`,
        totalDamaged: sql<number>`coalesce(sum(${inventoryLocations.damagedQuantity}), 0)::int`,
        lowStockCount: sql<number>`count(*) filter (where ${inventoryLocations.quantity} - ${inventoryLocations.reservedQuantity} <= coalesce(${inventoryLocations.reorderPoint}, ${inventoryLocations.minStock}, 5) and ${inventoryLocations.quantity} - ${inventoryLocations.reservedQuantity} > 0)::int`,
        outOfStockCount: sql<number>`count(*) filter (where ${inventoryLocations.quantity} - ${inventoryLocations.reservedQuantity} <= 0)::int`,
      })
      .from(inventoryLocations)
      .where(eq(inventoryLocations.warehouseId, warehouseId));
  }
}
