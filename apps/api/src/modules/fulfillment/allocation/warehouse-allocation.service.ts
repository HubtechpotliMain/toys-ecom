import { Inject, Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import {
  createDatabase,
  inventoryLocations,
  orderItems,
  orders,
  warehouses,
} from '@repo/database';
import { DRIZZLE } from '../../../common/constants';

export interface AllocationCandidate {
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  score: number;
  stockCoverage: number;
  priority: number;
  isDefault: boolean;
  cityMatch: boolean;
  stateMatch: boolean;
  canFulfillAll: boolean;
}

@Injectable()
export class WarehouseAllocationService {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() {
    return this.drizzle.db;
  }

  async allocateForOrder(orderId: string, overrideWarehouseId?: string) {
    const [order] = await this.db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!order) throw new NotFoundException('Order not found');

    const items = await this.db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
    if (!items.length) throw new BadRequestException('Order has no items');

    let warehouseId = overrideWarehouseId;
    let candidates: AllocationCandidate[] = [];

    if (!warehouseId) {
      candidates = await this.scoreWarehouses(items, order.shippingAddress as Record<string, string>);
      const best = candidates.find((c) => c.canFulfillAll) ?? candidates[0];
      if (!best) throw new BadRequestException('No active warehouse available for allocation');
      warehouseId = best.warehouseId;
    }

    await this.db
      .update(orders)
      .set({ warehouseId, updatedAt: new Date() })
      .where(eq(orders.id, orderId));

    await this.db
      .update(orderItems)
      .set({ warehouseId, updatedAt: new Date() })
      .where(eq(orderItems.orderId, orderId));

    return {
      orderId,
      warehouseId,
      candidates,
      overridden: Boolean(overrideWarehouseId),
    };
  }

  async scoreWarehouses(
    items: Array<{ variantId: string; quantity: number }>,
    shippingAddress?: Record<string, string>,
  ): Promise<AllocationCandidate[]> {
    const active = await this.db
      .select()
      .from(warehouses)
      .where(and(eq(warehouses.isActive, true), isNull(warehouses.deletedAt)))
      .orderBy(asc(warehouses.priority), desc(warehouses.isDefault));

    if (!active.length) return [];

    const variantIds = items.map((i) => i.variantId);
    const stockRows = await this.db
      .select()
      .from(inventoryLocations)
      .where(inArray(inventoryLocations.variantId, variantIds));

    const stockMap = new Map<string, Map<string, number>>();
    for (const row of stockRows) {
      const available = row.quantity - row.reservedQuantity;
      if (!stockMap.has(row.warehouseId)) stockMap.set(row.warehouseId, new Map());
      stockMap.get(row.warehouseId)!.set(row.variantId, available);
    }

    const city = (shippingAddress?.city ?? '').toLowerCase();
    const state = (shippingAddress?.state ?? '').toLowerCase();

    const scored: AllocationCandidate[] = active.map((wh) => {
      const whStock = stockMap.get(wh.id) ?? new Map();
      let covered = 0;
      for (const item of items) {
        const available = whStock.get(item.variantId) ?? 0;
        if (available >= item.quantity) covered += 1;
      }
      const stockCoverage = items.length ? covered / items.length : 0;
      const canFulfillAll = covered === items.length;
      const cityMatch = Boolean(city && wh.city?.toLowerCase() === city);
      const stateMatch = Boolean(state && wh.state?.toLowerCase() === state);

      let score = stockCoverage * 100;
      score += Math.max(0, 20 - (wh.priority ?? 0));
      if (wh.isDefault) score += 15;
      if (cityMatch) score += 25;
      else if (stateMatch) score += 10;
      if (!canFulfillAll) score -= 50;

      return {
        warehouseId: wh.id,
        warehouseCode: wh.code,
        warehouseName: wh.name,
        score,
        stockCoverage,
        priority: wh.priority,
        isDefault: wh.isDefault,
        cityMatch,
        stateMatch,
        canFulfillAll,
      };
    });

    return scored.sort((a, b) => b.score - a.score);
  }

  async getDefaultWarehouseId() {
    const [row] = await this.db
      .select({ id: warehouses.id })
      .from(warehouses)
      .where(and(eq(warehouses.isDefault, true), eq(warehouses.isActive, true)))
      .limit(1);
    if (row) return row.id;
    const [fallback] = await this.db
      .select({ id: warehouses.id })
      .from(warehouses)
      .where(and(eq(warehouses.isActive, true), isNull(warehouses.deletedAt)))
      .orderBy(asc(warehouses.priority), asc(warehouses.createdAt))
      .limit(1);
    if (!fallback) throw new NotFoundException('No active warehouse configured');
    return fallback.id;
  }
}
