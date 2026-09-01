import { Injectable, Logger, OnModuleInit, Inject } from '@nestjs/common';
import { createDatabase, withTransaction, type DbTransaction } from '@repo/database';
import { softModuleInit } from '../../common/utils/soft-module-init';
import { DRIZZLE } from '../../common/constants';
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
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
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
    tx?: DbTransaction,
  ) {
    const expiresAt = new Date(Date.now() + ttlMinutes * 60_000);
    // Both the stock reservation and the reservedStock record creation must succeed or
    // fail together. Without a shared transaction, a reservedStock insert failure would
    // leave the inventory reserved with no record to release it — a permanent orphan.
    // If the caller already has an open transaction (e.g. checkout order creation), join it
    // instead of opening a nested one so the whole order-creation flow is atomic.
    const run = async (activeTx: DbTransaction) => {
      await this.inventory.reserveStockBatch(items, activeTx);
      for (const item of items) {
        await this.repo.createReservation(
          { orderId, variantId: item.variantId, quantity: item.quantity, expiresAt },
          activeTx,
        );
      }
    };
    if (tx) await run(tx);
    else await withTransaction(this.drizzle.db, run);
    return expiresAt;
  }

  /**
   * Claim-then-release, not select-then-release-then-delete: two failure
   * signals for the same order (a PAYMENT_FAILED webhook alongside a
   * USER_DROPPED one, or the expiry sweeper racing a failure webhook) both used
   * to read the same reservation rows and hand the same units back to the pool
   * twice, inflating stock. The DELETE ... RETURNING claims the rows atomically,
   * so the loser gets an empty list and releases nothing.
   */
  async releaseForOrder(orderId: string) {
    const rows = await this.repo.claimReservationsByOrder(orderId);
    for (const row of rows) {
      await this.inventory.releaseStock(row.variantId, row.quantity);
    }
  }

  async commitForOrder(orderId: string) {
    // Same claim-first rule as releaseForOrder — a commit racing a release (or
    // another commit) must not double-count either direction.
    const rows = await this.repo.claimReservationsByOrder(orderId);
    if (rows.length === 0) {
      // Payment for this order captured, but its stock reservation is gone
      // — either it already expired and was released back to the pool by
      // releaseExpired() (default TTL 30min; a slow/delayed UPI approval or
      // webhook can plausibly outlast that), or commitForOrder was called
      // twice. Either way there is nothing left to atomically commit here,
      // so this order may have been confirmed with **no stock actually
      // held for it** — a silent oversell risk. This must not fail the
      // payment confirmation itself (the customer has already paid), but it
      // must not pass silently either — surface it loudly for ops to
      // reconcile inventory manually.
      this.logger.error(
        `commitForOrder(${orderId}): no active reservation found to commit — payment was captured but ` +
          `inventory may not be held for this order (reservation likely expired before payment completed). ` +
          `Manual inventory reconciliation required.`,
      );
      return;
    }
    for (const row of rows) {
      await this.inventory.commitStock(row.variantId, row.quantity, orderId);
    }
    // Rows were already removed by the claim above.
  }

  async releaseExpired() {
    let rows;
    try {
      rows = await this.repo.findExpiredReservations(new Date());
    } catch (err) {
      const cause = err instanceof Error ? (err as { cause?: unknown }).cause : undefined;
      this.logger.warn(`Could not query expired reservations: ${err}${cause ? ` — caused by: ${cause instanceof Error ? cause.message : JSON.stringify(cause)}` : ''}`);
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
