import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import {
  createDatabase,
  inventory,
  inventoryLocations,
  lowStockAlerts,
  stockHistory,
  warehouses,
  withRetryableTransaction,
  withTransaction,
  type DbTransaction,
} from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import {
  BUCKET_COLUMN_MAP,
  StockBucket,
  StockMovementContext,
  WarehouseStockRow,
} from './stock-movement.types';
import { resolveStockDelta } from './stock-movement.utils';

@Injectable()
export class StockMovementService {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  private get db() {
    return this.drizzle.db;
  }

  /**
   * Pass the open transaction when calling this from inside one.
   *
   * Without it the lookup asks the pool for a *second* connection while the
   * caller's transaction still holds the first. At `max: 10`, ten concurrent
   * checkouts hold all ten connections and every one of them then waits for an
   * eleventh that can never be handed out — the pool deadlocks against itself,
   * and no Postgres timeout fires because the query never reaches the server.
   */
  async getDefaultWarehouseId(executor?: DbTransaction): Promise<string> {
    const runner = executor ?? this.db;
    const [row] = await runner
      .select({ id: warehouses.id })
      .from(warehouses)
      .where(and(eq(warehouses.isDefault, true), eq(warehouses.isActive, true)))
      .limit(1);
    if (row) return row.id;
    // No default configured: fall back to the highest-priority active
    // warehouse, deterministically (the previous unordered LIMIT 1 could pick
    // a different warehouse per call). Never a hard-coded code.
    const [fallback] = await runner
      .select({ id: warehouses.id })
      .from(warehouses)
      .where(and(eq(warehouses.isActive, true), isNull(warehouses.deletedAt)))
      .orderBy(asc(warehouses.priority), asc(warehouses.createdAt))
      .limit(1);
    if (!fallback) throw new NotFoundException('No active warehouse configured — set a default warehouse in Admin → Warehouses');
    return fallback.id;
  }

  async ensureWarehouseStock(variantId: string, warehouseId: string) {
    const [existing] = await this.db
      .select()
      .from(inventoryLocations)
      .where(
        and(
          eq(inventoryLocations.variantId, variantId),
          eq(inventoryLocations.warehouseId, warehouseId),
        ),
      )
      .limit(1);
    if (existing) return existing as WarehouseStockRow;

    const [created] = await this.db
      .insert(inventoryLocations)
      .values({ variantId, warehouseId })
      .returning();
    return created as WarehouseStockRow;
  }

  async execute(ctx: StockMovementContext, existingTx?: DbTransaction) {
    if (ctx.quantity <= 0 && !['adjustment', 'audit_correction', 'manual_adjustment'].includes(ctx.movementType)) {
      throw new BadRequestException('Quantity must be positive');
    }

    const run = async (tx: DbTransaction) => this.executeInTransaction(tx, ctx);
    return existingTx ? run(existingTx) : withTransaction(this.db, run);
  }

  private async executeInTransaction(tx: DbTransaction, ctx: StockMovementContext) {
      const [stock] = await tx
        .select()
        .from(inventoryLocations)
        .where(
          and(
            eq(inventoryLocations.variantId, ctx.variantId),
            eq(inventoryLocations.warehouseId, ctx.warehouseId),
          ),
        )
        .limit(1);

      let row = stock as WarehouseStockRow | undefined;
      if (!row) {
        // Backfill from aggregate to fix legacy products where only `inventory` exists
        const [aggregate] = await tx
          .select({ quantity: inventory.quantity, reservedQuantity: inventory.reservedQuantity })
          .from(inventory)
          .where(eq(inventory.variantId, ctx.variantId))
          .limit(1);
          
        const [created] = await tx
          .insert(inventoryLocations)
          .values({ 
            variantId: ctx.variantId, 
            warehouseId: ctx.warehouseId,
            quantity: aggregate?.quantity ?? 0,
            reservedQuantity: aggregate?.reservedQuantity ?? 0,
          })
          .returning();
        row = created as WarehouseStockRow;
      }

      const column = BUCKET_COLUMN_MAP[ctx.bucket];
      const before = row[column] as number;
      const delta = resolveStockDelta(ctx.movementType, ctx.bucket, ctx.quantity);
      const after = before + delta;
      if (after < 0) throw new BadRequestException(`Insufficient ${ctx.bucket} stock`);

      if (ctx.movementType === 'reserve' && ctx.bucket === 'reserved') {
        const available = row.quantity - row.reservedQuantity;
        if (available < ctx.quantity) {
          throw new BadRequestException(`Insufficient stock to reserve: variant ${ctx.variantId} has ${available} available but ${ctx.quantity} requested`);
        }
      }

      const [updated] = await tx
        .update(inventoryLocations)
        .set({
          [column]: after,
          version: row.version + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(inventoryLocations.id, row.id),
            eq(inventoryLocations.version, row.version),
          ),
        )
        .returning();

      if (!updated) {
        throw new ConflictException('Stock was modified concurrently; retry the operation');
      }

      await tx.insert(stockHistory).values({
        variantId: ctx.variantId,
        warehouseId: ctx.warehouseId,
        changeType: ctx.movementType,
        stockBucket: ctx.bucket,
        quantityChange: delta,
        quantityBefore: before,
        quantityAfter: after,
        referenceType: ctx.referenceType,
        referenceId: ctx.referenceId,
        reason: ctx.reason,
        notes: ctx.notes,
        oldValues: { [column]: before },
        newValues: { [column]: after },
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        createdBy: ctx.createdBy,
      });

      await this.syncAggregateInventory(tx, ctx.variantId);
      await this.checkLowStockAlert(tx, ctx.variantId, ctx.warehouseId);

      return { before, after, delta, warehouseStock: updated };
  }

  async executeBatch(contexts: StockMovementContext[]) {
    // Same deterministic lock order as reserveStockBatch. The sort is stable, so
    // several movements against one variant (the available/reserved pair a sale
    // writes) keep the order the caller gave them.
    const ordered = [...contexts].sort((a, b) =>
      a.variantId < b.variantId ? -1 : a.variantId > b.variantId ? 1 : 0,
    );
    return withRetryableTransaction(this.db, async (tx) => {
      const results = [];
      for (const ctx of ordered) {
        results.push(await this.executeInTransaction(tx, ctx));
      }
      return results;
    });
  }

  async syncAggregateInventory(tx: DbTransaction, variantId: string) {
    const [totals] = await tx
      .select({
        quantity: sql<number>`coalesce(sum(${inventoryLocations.quantity}), 0)::int`,
        reservedQuantity: sql<number>`coalesce(sum(${inventoryLocations.reservedQuantity}), 0)::int`,
      })
      .from(inventoryLocations)
      .where(eq(inventoryLocations.variantId, variantId));

    const qty = totals?.quantity ?? 0;
    const reserved = totals?.reservedQuantity ?? 0;

    const [existing] = await tx
      .select()
      .from(inventory)
      .where(eq(inventory.variantId, variantId))
      .limit(1);

    if (existing) {
      await tx
        .update(inventory)
        .set({
          quantity: qty,
          reservedQuantity: reserved,
          version: existing.version + 1,
          updatedAt: new Date(),
        })
        .where(eq(inventory.id, existing.id));
    } else {
      await tx.insert(inventory).values({
        variantId,
        quantity: qty,
        reservedQuantity: reserved,
      });
    }
  }

  private async checkLowStockAlert(tx: DbTransaction, variantId: string, warehouseId: string) {
    const [stock] = await tx
      .select()
      .from(inventoryLocations)
      .where(
        and(
          eq(inventoryLocations.variantId, variantId),
          eq(inventoryLocations.warehouseId, warehouseId),
        ),
      )
      .limit(1);
    if (!stock) return;

    const available = stock.quantity - stock.reservedQuantity;
    const threshold = stock.reorderPoint ?? stock.minStock ?? 5;

    if (available > 0 && available <= threshold) {
      await tx.insert(lowStockAlerts).values({
        variantId,
        warehouseId,
        quantityAtAlert: available,
        threshold,
      });
    }
  }

  getBucketValue(row: WarehouseStockRow, bucket: StockBucket): number {
    return row[BUCKET_COLUMN_MAP[bucket]] as number;
  }
}
