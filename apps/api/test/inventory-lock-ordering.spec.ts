import { describe, expect, it } from 'vitest';
import { InventoryService } from '../src/modules/inventory/inventory.service';
import type { StockMovementService } from '../src/modules/wms/stock-movement/stock-movement.service';

/**
 * Two properties of the concurrent-checkout path, both invisible in the happy
 * case and both capable of taking the site down under load:
 *
 * 1. **Lock order.** Each reservation row-locks its inventory_locations row at
 *    the UPDATE and holds it to commit. Two carts containing variants A and B
 *    in opposite order each end up holding the row the other wants, and
 *    Postgres kills one with 40P01. Sorting the items means every transaction
 *    walks the rows the same way, so the second one simply waits.
 *
 * 2. **Connections.** The default-warehouse lookup used to run on the pool
 *    while the caller's transaction already held a connection. At `max: 10`,
 *    ten simultaneous checkouts hold all ten and then each wait for an
 *    eleventh that cannot exist. Nothing times out, because the query never
 *    reaches Postgres — the service simply stops serving checkouts.
 *
 * These are unit tests over a fake movement service because both properties are
 * about *the order and the executor of the calls*, which is exactly what a fake
 * can observe and a passing integration test cannot.
 */

interface Call {
  variantId: string;
  executor: unknown;
}

function makeService() {
  const calls: Call[] = [];
  const warehouseLookups: unknown[] = [];

  const movement = {
    getDefaultWarehouseId: async (executor?: unknown) => {
      warehouseLookups.push(executor);
      return 'warehouse-1';
    },
    execute: async (ctx: { variantId: string }, executor?: unknown) => {
      calls.push({ variantId: ctx.variantId, executor });
      return { before: 0, after: 0, delta: 0 };
    },
  } as unknown as StockMovementService;

  const service = new InventoryService(
    {} as never,
    movement,
    { db: { transaction: async () => undefined } } as never,
  );

  return { service, calls, warehouseLookups };
}

describe('reserveStockBatch — deadlock avoidance', () => {
  it('acquires locks in variant-id order regardless of cart order', async () => {
    const { service, calls } = makeService();
    const tx = { id: 'tx' } as never;

    await service.reserveStockBatch(
      [
        { variantId: 'ccc', quantity: 1 },
        { variantId: 'aaa', quantity: 2 },
        { variantId: 'bbb', quantity: 1 },
      ],
      tx,
    );

    expect(calls.map((c) => c.variantId)).toEqual(['aaa', 'bbb', 'ccc']);
  });

  it('gives two carts with the same variants the same lock order', async () => {
    // The concrete deadlock: cart 1 is [A, B], cart 2 is [B, A].
    const first = makeService();
    const second = makeService();
    const tx = { id: 'tx' } as never;

    await first.service.reserveStockBatch(
      [
        { variantId: 'variant-a', quantity: 1 },
        { variantId: 'variant-b', quantity: 1 },
      ],
      tx,
    );
    await second.service.reserveStockBatch(
      [
        { variantId: 'variant-b', quantity: 1 },
        { variantId: 'variant-a', quantity: 1 },
      ],
      tx,
    );

    expect(first.calls.map((c) => c.variantId)).toEqual(second.calls.map((c) => c.variantId));
  });

  it('does not mutate the caller’s array', async () => {
    const { service } = makeService();
    const items = [
      { variantId: 'zzz', quantity: 1 },
      { variantId: 'aaa', quantity: 1 },
    ];
    await service.reserveStockBatch(items, {} as never);
    expect(items.map((i) => i.variantId)).toEqual(['zzz', 'aaa']);
  });
});

describe('reserveStockBatch — pool safety', () => {
  it('resolves the warehouse on the caller’s transaction, not the pool', async () => {
    const { service, warehouseLookups } = makeService();
    const tx = { id: 'checkout-tx' } as never;

    await service.reserveStockBatch([{ variantId: 'aaa', quantity: 1 }], tx);

    // Passing the transaction is what keeps this off a second connection.
    expect(warehouseLookups).toEqual([tx]);
  });

  it('runs every movement on the caller’s transaction', async () => {
    const { service, calls } = makeService();
    const tx = { id: 'checkout-tx' } as never;

    await service.reserveStockBatch(
      [
        { variantId: 'aaa', quantity: 1 },
        { variantId: 'bbb', quantity: 1 },
      ],
      tx,
    );

    expect(calls.every((c) => c.executor === tx)).toBe(true);
  });
});
