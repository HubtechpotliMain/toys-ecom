import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { softModuleInit } from '../../common/utils/soft-module-init';
import { InventoryService } from './inventory.service';
import { InventoryRepository } from './inventory.repository';

const DEFAULT_TTL_MINUTES = 30;

@Injectable()
export class InventoryLockService implements OnModuleInit {
  private readonly logger = new Logger(InventoryLockService.name);
  private interval: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly inventory: InventoryService,
    private readonly repo: InventoryRepository,
  ) {}

  async onModuleInit() {
    await softModuleInit(this.logger, 'InventoryLockService', () => {
      this.interval = setInterval(() => {
        void this.releaseExpired().catch((err) => {
          this.logger.warn(`Expired reservation cleanup failed: ${err}`);
        });
      }, 60_000);
    });
  }

  async reserveForOrder(
    orderId: string,
    items: Array<{ variantId: string; quantity: number }>,
    ttlMinutes = DEFAULT_TTL_MINUTES,
  ) {
    const expiresAt = new Date(Date.now() + ttlMinutes * 60_000);
    for (const item of items) {
      await this.inventory.reserveStock(item.variantId, item.quantity);
      await this.repo.createReservation({
        orderId,
        variantId: item.variantId,
        quantity: item.quantity,
        expiresAt,
      });
    }
    return expiresAt;
  }

  async releaseForOrder(orderId: string) {
    const rows = await this.repo.findReservationsByOrder(orderId);
    for (const row of rows) {
      await this.inventory.releaseStock(row.variantId, row.quantity);
    }
    await this.repo.deleteReservationsByOrder(orderId);
  }

  async commitForOrder(orderId: string) {
    const rows = await this.repo.findReservationsByOrder(orderId);
    for (const row of rows) {
      await this.inventory.commitStock(row.variantId, row.quantity, orderId);
    }
    await this.repo.deleteReservationsByOrder(orderId);
  }

  async releaseExpired() {
    let rows;
    try {
      rows = await this.repo.findExpiredReservations(new Date());
    } catch (err) {
      this.logger.warn(`Could not query expired reservations: ${err}`);
      return;
    }
    const byOrder = new Map<string, typeof rows>();
    for (const row of rows) {
      if (!row.orderId) continue;
      const list = byOrder.get(row.orderId) ?? [];
      list.push(row);
      byOrder.set(row.orderId, list);
    }
    for (const [orderId] of byOrder) {
      try {
        await this.releaseForOrder(orderId);
        this.logger.log(`Released expired reservation for order ${orderId}`);
      } catch (err) {
        this.logger.warn(`Failed to release order ${orderId}: ${err}`);
      }
    }
  }
}
