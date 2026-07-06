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
