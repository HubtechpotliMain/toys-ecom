import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { withRetryableTransaction, type DbTransaction } from '@repo/database';
import { InventoryRepository, InventoryListParams } from './inventory.repository';
import { StockMovementService } from '../wms/stock-movement/stock-movement.service';
import { DRIZZLE } from '../../common/constants';
import { Inject } from '@nestjs/common';
import { createDatabase } from '@repo/database';

@Injectable()
export class InventoryService {
  constructor(
    private readonly repo: InventoryRepository,
    private readonly movement: StockMovementService,
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
  ) {}

  async getStock(variantId: string) {
    const [row] = await this.repo.findByVariant(variantId);
    if (!row) throw new NotFoundException('Inventory not found');
    return { ...row, available: row.quantity - row.reservedQuantity };
  }

  async getStockBatch(variantIds: string[]) {
    const unique = Array.from(new Set(variantIds)).filter(Boolean);
    const rows = await this.repo.findByVariants(unique);
    const map = new Map<string, { quantity: number; reservedQuantity: number; available: number; lowStockThreshold: number | null }>();
    for (const row of rows) {
      map.set(row.variantId, {
        quantity: row.quantity,
        reservedQuantity: row.reservedQuantity,
        available: row.quantity - row.reservedQuantity,
        lowStockThreshold: row.lowStockThreshold ?? null,
      });
    }
    return map;
  }

  async adjustStock(variantId: string, change: number, changeType: string, notes?: string, createdBy?: string) {
    const warehouseId = await this.movement.getDefaultWarehouseId();
    await this.movement.execute({
      variantId,
      warehouseId,
      movementType: changeType === 'manual_adjustment' ? 'manual_adjustment' : 'adjustment',
      bucket: 'available',
      quantity: change,
      notes,
      createdBy,
      reason: changeType,
    });
    return this.getStock(variantId);
  }

  async reserveStock(variantId: string, qty: number, warehouseId?: string, tx?: DbTransaction) {
    const whId = warehouseId ?? (await this.movement.getDefaultWarehouseId());
    await this.movement.execute(
      {
        variantId,
        warehouseId: whId,
        movementType: 'reserve',
        bucket: 'reserved',
        quantity: qty,
      },
      tx,
    );
    return true;
  }

  async reserveStockBatch(items: Array<{ variantId: string; quantity: number }>, tx?: DbTransaction) {
    // The pre-check is intentionally omitted here. The stock availability check and
    // optimistic-locking update in StockMovementService.executeInTransaction() are the
    // authoritative gate — reading the aggregate table outside a transaction would create
    // a TOCTOU window where two concurrent reservations could both pass a stale check.
    //
    // Deterministic lock order. Each reservation takes a row lock on
    // inventory_locations at its UPDATE, and the locks are held until the
    // transaction commits. Two carts containing the same two variants in
    // opposite order would each hold the row the other is waiting for, and
    // Postgres would kill one with 40P01. Sorting by variantId means every
    // transaction in the system walks the rows in the same direction, so the
    // second one blocks and waits instead of deadlocking. Sorting here rather
    // than in the callers covers every path into the batch reserve.
    const ordered = [...items].sort((a, b) => (a.variantId < b.variantId ? -1 : a.variantId > b.variantId ? 1 : 0));

    const run = async (activeTx: DbTransaction) => {
      // Resolved on the active transaction, never on the pool: see
      // StockMovementService.getDefaultWarehouseId.
      const warehouseId = await this.movement.getDefaultWarehouseId(activeTx);
      for (const item of ordered) {
        await this.movement.execute(
          {
            variantId: item.variantId,
            warehouseId,
            movementType: 'reserve',
            bucket: 'reserved',
            quantity: item.quantity,
          },
          activeTx,
        );
      }
      return true;
    };
    // Only the transaction we own may be retried. When the caller passes one in
    // (checkout order creation) the retry decision belongs to whoever opened it.
    return tx ? run(tx) : withRetryableTransaction(this.drizzle.db, run);
  }

  async releaseStock(variantId: string, qty: number, warehouseId?: string) {
    const whId = warehouseId ?? (await this.movement.getDefaultWarehouseId());
    try {
      await this.movement.execute({
        variantId,
        warehouseId: whId,
        movementType: 'release',
        bucket: 'reserved',
        quantity: qty,
      });
    } catch {
      // Tolerate over-release during cleanup
    }
  }

  async commitStock(variantId: string, qty: number, referenceId?: string, warehouseId?: string) {
    const whId = warehouseId ?? (await this.movement.getDefaultWarehouseId());
    await this.movement.executeBatch([
      {
        variantId,
        warehouseId: whId,
        movementType: 'sale',
        bucket: 'available',
        quantity: qty,
        referenceType: 'order',
        referenceId,
      },
      {
        variantId,
        warehouseId: whId,
        movementType: 'sale',
        bucket: 'reserved',
        quantity: qty,
        referenceType: 'order',
        referenceId,
      },
    ]);
  }

  /**
   * Puts sold units back into available stock, in one batch.
   *
   * This is the inverse of the `sale`/`available` half of {@link commitStock},
   * and deliberately *not* the inverse of its `sale`/`reserved` half: once a
   * sale is committed the reservation is gone, so there is nothing to hand
   * back to the reserved bucket. Adding to `available` is the whole job.
   *
   * Batched rather than looped because the caller holds no transaction and a
   * per-item loop here is ~8 statements per line (see StockMovementService).
   */
  async restockSoldStock(
    items: Array<{ variantId: string; quantity: number }>,
    referenceId?: string,
    warehouseId?: string,
  ) {
    if (!items.length) return;
    const whId = warehouseId ?? (await this.movement.getDefaultWarehouseId());
    await this.movement.executeBatch(
      items.map((item) => ({
        variantId: item.variantId,
        warehouseId: whId,
        movementType: 'return' as const,
        bucket: 'available' as const,
        quantity: item.quantity,
        referenceType: 'order',
        referenceId,
        reason: 'order_cancelled_restock',
      })),
    );
  }

  async list(params: InventoryListParams = {}) {
    const [rows, countResult] = await this.repo.listEnriched(params);
    const total = countResult[0]?.count ?? 0;
    const page = params.page ?? 1;
    const limit = params.limit ?? 50;
    return {
      items: rows.map((row) => ({
        ...row,
        status: row.available <= 0 ? 'out_of_stock' : row.available <= row.lowStockThreshold ? 'low_stock' : 'in_stock',
      })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  listAll() {
    return this.repo.listAll();
  }

  getHistory(variantId: string) {
    return this.repo.getHistory(variantId);
  }

  async getDashboardSummary() {
    const [summary] = await this.repo.getDashboardSummary();
    return summary ?? {
      totalSkus: 0,
      totalAvailable: 0,
      totalReserved: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
    };
  }

  async updateSettings(variantId: string, patch: { lowStockThreshold?: number }) {
    const [row] = await this.repo.findByVariant(variantId);
    if (!row) throw new NotFoundException('Inventory not found');
    const [updated] = await this.repo.updateSettings(variantId, patch);
    if (!updated) throw new NotFoundException('Inventory not found');
    return { ...updated, available: updated.quantity - updated.reservedQuantity };
  }
}
