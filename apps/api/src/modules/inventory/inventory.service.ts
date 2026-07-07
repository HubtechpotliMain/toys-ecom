import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InventoryRepository } from './inventory.repository';

@Injectable()
export class InventoryService {
  constructor(private readonly repo: InventoryRepository) {}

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
    const [row] = await this.repo.findByVariant(variantId);
    if (!row) throw new NotFoundException('Inventory not found');
    const before = row.quantity;
    const after = before + change;
    if (after < 0) throw new BadRequestException('Insufficient stock');
    await this.repo.update(row.id, { quantity: after, version: row.version + 1, updatedAt: new Date() });
    await this.repo.addHistory({ variantId, changeType, quantityChange: change, quantityBefore: before, quantityAfter: after, notes, createdBy });
    return { variantId, quantity: after, available: after - row.reservedQuantity };
  }

  async reserveStock(variantId: string, qty: number) {
    const [row] = await this.repo.findByVariant(variantId);
    if (!row) throw new NotFoundException('Inventory not found');
    const available = row.quantity - row.reservedQuantity;
    if (available < qty) throw new BadRequestException('Insufficient stock');
    await this.repo.update(row.id, { reservedQuantity: row.reservedQuantity + qty, version: row.version + 1, updatedAt: new Date() });
    return true;
  }

  async reserveStockBatch(items: Array<{ variantId: string; quantity: number }>) {
    const variantIds = items.map((i) => i.variantId);
    const stock = await this.getStockBatch(variantIds);
    for (const item of items) {
      const row = stock.get(item.variantId);
      if (!row) throw new NotFoundException('Inventory not found');
      if (row.available < item.quantity) throw new BadRequestException('Insufficient stock');
    }
    for (const item of items) {
      const [row] = await this.repo.findByVariant(item.variantId);
      if (!row) throw new NotFoundException('Inventory not found');
      await this.repo.update(row.id, {
        reservedQuantity: row.reservedQuantity + item.quantity,
        version: row.version + 1,
        updatedAt: new Date(),
      });
    }
    return true;
  }

  async releaseStock(variantId: string, qty: number) {
    const [row] = await this.repo.findByVariant(variantId);
    if (!row) return;
    await this.repo.update(row.id, { reservedQuantity: Math.max(0, row.reservedQuantity - qty), version: row.version + 1, updatedAt: new Date() });
  }

  async commitStock(variantId: string, qty: number, referenceId?: string) {
    const [row] = await this.repo.findByVariant(variantId);
    if (!row) throw new NotFoundException('Inventory not found');
    const before = row.quantity;
    const after = before - qty;
    await this.repo.update(row.id, { quantity: after, reservedQuantity: Math.max(0, row.reservedQuantity - qty), version: row.version + 1, updatedAt: new Date() });
    await this.repo.addHistory({ variantId, changeType: 'sale', quantityChange: -qty, quantityBefore: before, quantityAfter: after, referenceType: 'order', referenceId });
  }

  listAll() { return this.repo.listAll(); }
  getHistory(variantId: string) { return this.repo.getHistory(variantId); }
}
