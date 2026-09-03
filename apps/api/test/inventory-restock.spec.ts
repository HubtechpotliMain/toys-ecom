import { describe, expect, it, beforeEach } from 'vitest';
import { InventoryLockService } from '../src/modules/inventory/inventory-lock.service';

/**
 * Inventory correctness around order cancellation.
 *
 * The bug these tests lock down: `commitForOrder` consumes an order's
 * reservation rows with a DELETE ... RETURNING, so a later cancellation calling
 * `releaseForOrder` claimed rows that no longer existed, got an empty list, and
 * returned nothing to available stock. Every cancelled or refunded *confirmed*
 * order permanently reduced sellable inventory.
 *
 * These are unit tests over fakes rather than integration tests, deliberately.
 * The property that matters is the claim protocol — who wins when two callers
 * race — and the fakes below reproduce Postgres's serialization semantics for
 * the exact two statements the real code depends on:
 *
 *   DELETE FROM reserved_stock WHERE order_id = $1 RETURNING *
 *   UPDATE orders SET stock_restored_at = now()
 *     WHERE id = $1 AND stock_committed_at IS NOT NULL AND stock_restored_at IS NULL
 *     RETURNING id
 *
 * Both are single-statement atomic claims: the loser observes the winner's
 * committed effect and matches zero rows. Modelling that is what lets these
 * tests catch double-restock, which a happy-path integration test would not.
 */

interface Reservation {
  orderId: string;
  variantId: string;
  quantity: number;
}

class FakeWorld {
  /** variantId → units available for sale */
  available = new Map<string, number>();
  /** variantId → units held for pending orders */
  reserved = new Map<string, number>();
  reservations: Reservation[] = [];
  orders = new Map<string, { stockCommittedAt: Date | null; stockRestoredAt: Date | null }>();
  orderItems = new Map<string, Array<{ variantId: string; quantity: number }>>();
  /** Every restock movement, so double-credits are visible even if net stock looks right. */
  restockCalls: Array<{ orderId?: string; items: Array<{ variantId: string; quantity: number }> }> = [];
  failNextRestock = false;

  seedVariant(variantId: string, qty: number) {
    this.available.set(variantId, qty);
    this.reserved.set(variantId, 0);
  }

  seedOrder(orderId: string, items: Array<{ variantId: string; quantity: number }>) {
    this.orders.set(orderId, { stockCommittedAt: null, stockRestoredAt: null });
    this.orderItems.set(orderId, items);
  }

  availableOf(variantId: string) {
    return this.available.get(variantId) ?? 0;
  }
  reservedOf(variantId: string) {
    return this.reserved.get(variantId) ?? 0;
  }
  /** What a shopper can actually buy right now. */
  sellableOf(variantId: string) {
    return this.availableOf(variantId) - this.reservedOf(variantId);
  }
}

function buildService(world: FakeWorld) {
  const repo = {
    // DELETE ... RETURNING — atomic claim. Splicing the array models the fact
    // that a second concurrent caller finds nothing left.
    claimReservationsByOrder: async (orderId: string) => {
      const claimed = world.reservations.filter((r) => r.orderId === orderId);
      world.reservations = world.reservations.filter((r) => r.orderId !== orderId);
      return claimed;
    },
    markStockCommitted: async (orderId: string) => {
      const order = world.orders.get(orderId);
      if (order && order.stockCommittedAt === null) order.stockCommittedAt = new Date();
    },
    // UPDATE ... WHERE committed IS NOT NULL AND restored IS NULL RETURNING id
    claimStockRestore: async (orderId: string) => {
      const order = world.orders.get(orderId);
      if (!order) return [];
      if (order.stockCommittedAt === null) return [];
      if (order.stockRestoredAt !== null) return [];
      order.stockRestoredAt = new Date();
      return [{ id: orderId }];
    },
    getOrderItemsForRestock: async (orderId: string) => world.orderItems.get(orderId) ?? [],
    createReservation: async (row: Reservation) => {
      world.reservations.push(row);
    },
    findExpiredReservations: async () => [],
  };

  const inventory = {
    reserveStockBatch: async (items: Array<{ variantId: string; quantity: number }>) => {
      for (const item of items) {
        if (world.sellableOf(item.variantId) < item.quantity) {
          throw new Error(`Insufficient stock to reserve ${item.variantId}`);
        }
        world.reserved.set(item.variantId, world.reservedOf(item.variantId) + item.quantity);
      }
      return true;
    },
    releaseStock: async (variantId: string, qty: number) => {
      world.reserved.set(variantId, Math.max(0, world.reservedOf(variantId) - qty));
    },
    // Mirrors the real commitStock: sale/available AND sale/reserved.
    commitStock: async (variantId: string, qty: number) => {
      world.available.set(variantId, world.availableOf(variantId) - qty);
      world.reserved.set(variantId, Math.max(0, world.reservedOf(variantId) - qty));
    },
    restockSoldStock: async (
      items: Array<{ variantId: string; quantity: number }>,
      referenceId?: string,
    ) => {
      if (world.failNextRestock) {
        world.failNextRestock = false;
        throw new Error('stock movement failed');
      }
      world.restockCalls.push({ orderId: referenceId, items });
      for (const item of items) {
        world.available.set(item.variantId, world.availableOf(item.variantId) + item.quantity);
      }
    },
  };

  const service = new InventoryLockService(
    inventory as never,
    repo as never,
    { db: {} } as never,
  );
  return service;
}

const SKU = 'variant-a';

describe('inventory restock on cancellation', () => {
  let world: FakeWorld;
  let svc: InventoryLockService;

  beforeEach(() => {
    world = new FakeWorld();
    svc = buildService(world);
    world.seedVariant(SKU, 10);
    world.seedOrder('order-1', [{ variantId: SKU, quantity: 3 }]);
  });

  it('reserving holds stock without reducing available', async () => {
    await svc.reserveForOrder('order-1', [{ variantId: SKU, quantity: 3 }], 30, {} as never);
    expect(world.availableOf(SKU)).toBe(10);
    expect(world.reservedOf(SKU)).toBe(3);
    expect(world.sellableOf(SKU)).toBe(7);
  });

  it('confirming converts the reservation into a sale', async () => {
    await svc.reserveForOrder('order-1', [{ variantId: SKU, quantity: 3 }], 30, {} as never);
    await svc.commitForOrder('order-1');
    expect(world.availableOf(SKU)).toBe(7);
    expect(world.reservedOf(SKU)).toBe(0);
    expect(world.sellableOf(SKU)).toBe(7);
    expect(world.orders.get('order-1')?.stockCommittedAt).not.toBeNull();
  });

  it('cancelling an UNCONFIRMED order releases the reservation', async () => {
    await svc.reserveForOrder('order-1', [{ variantId: SKU, quantity: 3 }], 30, {} as never);
    const outcome = await svc.restoreStockForOrder('order-1');
    expect(outcome).toBe('released');
    expect(world.sellableOf(SKU)).toBe(10);
    expect(world.restockCalls).toHaveLength(0);
  });

  // The regression this whole change exists for.
  it('cancelling a CONFIRMED order restocks the sold units', async () => {
    await svc.reserveForOrder('order-1', [{ variantId: SKU, quantity: 3 }], 30, {} as never);
    await svc.commitForOrder('order-1');
    expect(world.sellableOf(SKU)).toBe(7);

    const outcome = await svc.restoreStockForOrder('order-1');

    expect(outcome).toBe('restocked');
    expect(world.sellableOf(SKU)).toBe(10);
    expect(world.restockCalls).toHaveLength(1);
    expect(world.restockCalls[0]?.items).toEqual([{ variantId: SKU, quantity: 3 }]);
  });

  it('refund-then-cancel of a confirmed order restocks exactly once', async () => {
    await svc.reserveForOrder('order-1', [{ variantId: SKU, quantity: 3 }], 30, {} as never);
    await svc.commitForOrder('order-1');

    // The refund path calls restore after processRefund; an admin cancel of the
    // same order calls it again.
    await svc.restoreStockForOrder('order-1');
    const second = await svc.restoreStockForOrder('order-1');

    expect(second).toBe('noop');
    expect(world.sellableOf(SKU)).toBe(10);
    expect(world.restockCalls).toHaveLength(1);
  });

  it('repeated cancellation never double-credits stock', async () => {
    await svc.reserveForOrder('order-1', [{ variantId: SKU, quantity: 3 }], 30, {} as never);
    await svc.commitForOrder('order-1');

    for (let i = 0; i < 5; i++) await svc.restoreStockForOrder('order-1');

    expect(world.sellableOf(SKU)).toBe(10);
    expect(world.restockCalls).toHaveLength(1);
  });

  it('concurrent cancellations restock exactly once', async () => {
    await svc.reserveForOrder('order-1', [{ variantId: SKU, quantity: 3 }], 30, {} as never);
    await svc.commitForOrder('order-1');

    const outcomes = await Promise.all([
      svc.restoreStockForOrder('order-1'),
      svc.restoreStockForOrder('order-1'),
      svc.restoreStockForOrder('order-1'),
    ]);

    expect(outcomes.filter((o) => o === 'restocked')).toHaveLength(1);
    expect(outcomes.filter((o) => o === 'noop')).toHaveLength(2);
    expect(world.sellableOf(SKU)).toBe(10);
    expect(world.restockCalls).toHaveLength(1);
  });

  it('a cancel racing the expiry sweeper releases exactly once', async () => {
    await svc.reserveForOrder('order-1', [{ variantId: SKU, quantity: 3 }], 30, {} as never);

    const outcomes = await Promise.all([
      svc.restoreStockForOrder('order-1'),
      svc.restoreStockForOrder('order-1'),
    ]);

    expect(outcomes.filter((o) => o === 'released')).toHaveLength(1);
    expect(world.sellableOf(SKU)).toBe(10);
    expect(world.reservedOf(SKU)).toBe(0);
  });

  it('never restocks an order whose stock was never committed', async () => {
    // Reservation expired and was swept before payment landed, so the units are
    // already back. Restocking here would credit stock that was never sold.
    world.seedOrder('order-ghost', [{ variantId: SKU, quantity: 4 }]);
    const outcome = await svc.restoreStockForOrder('order-ghost');
    expect(outcome).toBe('noop');
    expect(world.sellableOf(SKU)).toBe(10);
    expect(world.restockCalls).toHaveLength(0);
  });

  it('surfaces a failed restock instead of silently marking it done', async () => {
    await svc.reserveForOrder('order-1', [{ variantId: SKU, quantity: 3 }], 30, {} as never);
    await svc.commitForOrder('order-1');
    world.failNextRestock = true;

    await expect(svc.restoreStockForOrder('order-1')).rejects.toThrow('stock movement failed');
    expect(world.restockCalls).toHaveLength(0);
  });

  it('concurrent purchases cannot oversell the same variant', async () => {
    world.seedVariant('scarce', 5);
    world.seedOrder('o-a', [{ variantId: 'scarce', quantity: 3 }]);
    world.seedOrder('o-b', [{ variantId: 'scarce', quantity: 3 }]);

    await svc.reserveForOrder('o-a', [{ variantId: 'scarce', quantity: 3 }], 30, {} as never);
    await expect(
      svc.reserveForOrder('o-b', [{ variantId: 'scarce', quantity: 3 }], 30, {} as never),
    ).rejects.toThrow(/Insufficient stock/);

    expect(world.reservedOf('scarce')).toBe(3);
    expect(world.sellableOf('scarce')).toBe(2);
  });

  it('restocks every line of a multi-line order', async () => {
    world.seedVariant('v2', 8);
    world.seedOrder('order-multi', [
      { variantId: SKU, quantity: 2 },
      { variantId: 'v2', quantity: 5 },
    ]);
    await svc.reserveForOrder(
      'order-multi',
      [
        { variantId: SKU, quantity: 2 },
        { variantId: 'v2', quantity: 5 },
      ],
      30,
      {} as never,
    );
    await svc.commitForOrder('order-multi');
    expect(world.sellableOf(SKU)).toBe(8);
    expect(world.sellableOf('v2')).toBe(3);

    await svc.restoreStockForOrder('order-multi');

    expect(world.sellableOf(SKU)).toBe(10);
    expect(world.sellableOf('v2')).toBe(8);
    expect(world.restockCalls[0]?.items).toHaveLength(2);
  });
});
