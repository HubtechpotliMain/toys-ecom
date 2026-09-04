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
  /** True while the order's stock is still held in `reserved` (not yet committed or released). */
  async hasActiveReservation(orderId: string) {
    const rows = await this.repo.findReservationsByOrder(orderId);
    return rows.length > 0;
  }

  async releaseForOrder(orderId: string) {
    const rows = await this.repo.claimReservationsByOrder(orderId);
    for (const row of rows) {
      await this.inventory.releaseStock(row.variantId, row.quantity);
    }
    return rows.length;
  }

  /**
   * Return an order's stock to the pool, whichever state it is in.
   *
   * An order's units live in exactly one of two places, and cancelling has to
   * handle both:
   *
   *   not yet confirmed → held in `reserved`; release the reservation rows
   *   confirmed         → already sold out of `available`; restock from items
   *
   * `releaseForOrder` only ever handled the first. For the second it claimed
   * reservation rows that `commitForOrder` had already deleted, got an empty
   * list, and returned nothing — so every cancelled or refunded confirmed
   * order permanently reduced sellable inventory.
   *
   * Both branches are claim-first and therefore safe to call twice, from two
   * request handlers at once, or from the expiry sweeper racing a webhook.
   */
  async restoreStockForOrder(orderId: string): Promise<'released' | 'restocked' | 'noop'> {
    // Reservations still present ⇒ never committed. This claim is the
    // serialization point; a concurrent caller gets an empty list.
    const released = await this.releaseForOrder(orderId);
    if (released > 0) return 'released';

    // No reservations. Either this order never held any, or they were consumed
    // by commitForOrder. Only the latter owes stock back, and only once.
    const claimed = await this.repo.claimStockRestore(orderId);
    if (claimed.length === 0) return 'noop';

    const items = await this.repo.getOrderItemsForRestock(orderId);
    const restockable = items.filter((i) => i.variantId && i.quantity > 0);
    if (!restockable.length) return 'noop';

    try {
      await this.inventory.restockSoldStock(
        restockable.map((i) => ({ variantId: i.variantId as string, quantity: i.quantity })),
        orderId,
      );
    } catch (err) {
      // The claim is committed but the movement failed, so the units are now
      // owed to stock with nothing left to reclaim them. Surface it loudly —
      // this is exactly the silent-loss case this method exists to prevent.
      this.logger.error(
        `restoreStockForOrder(${orderId}): restore claimed but stock movement failed — ` +
          `${restockable.length} line(s) not returned to available stock. Manual reconciliation required.`,
        err instanceof Error ? err.stack : String(err),
      );
      throw err;
    }

    this.logger.log(
      `Restocked ${restockable.length} line(s) for cancelled confirmed order ${orderId}`,
    );
    return 'restocked';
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
    // Rows were already removed by the claim above — which is precisely why a
    // later cancellation cannot find them. Record that these units left
    // available stock so restoreStockForOrder knows to restock rather than
    // release. Written after the movements succeed: marking first and then
    // failing would make a cancel credit stock that was never actually sold.
    await this.repo.markStockCommitted(orderId);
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
