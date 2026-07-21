import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import {
  createDatabase,
  inventoryLocations,
  warehouseLocations,
  warehouses,
} from '@repo/database';
import { DRIZZLE } from '../../../common/constants';

@Injectable()
export class WarehouseRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() {
    return this.drizzle.db;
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

  findById(id: string) {
    return this.db
      .select()
      .from(warehouses)
      .where(and(eq(warehouses.id, id), isNull(warehouses.deletedAt)))
      .limit(1);
  }

  findByCode(code: string) {
    return this.db.select().from(warehouses).where(eq(warehouses.code, code)).limit(1);
  }

  create(data: typeof warehouses.$inferInsert) {
    return this.db.insert(warehouses).values(data).returning();
  }

  update(id: string, data: Partial<typeof warehouses.$inferInsert>) {
    return this.db
      .update(warehouses)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(warehouses.id, id))
      .returning();
  }

  clearDefaultFlag() {
    return this.db
      .update(warehouses)
      .set({ isDefault: false, updatedAt: new Date() })
      .where(eq(warehouses.isDefault, true));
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
