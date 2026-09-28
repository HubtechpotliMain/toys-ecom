import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * `withTransaction` is replaced with a pass-through that hands the callback a
 * sentinel `tx`. The fake repository below asserts it receives that sentinel,
 * which is what actually catches the class of bug this merge had before: work
 * that looked transactional but ran on the pooled connection instead.
 */
const TX_BRAND = Symbol('tx');
type FakeTx = { [TX_BRAND]: true; release: Array<() => void> };

vi.mock('@repo/database', () => ({
  withTransaction: async (_db: unknown, fn: (tx: unknown) => Promise<unknown>) => {
    // A distinct handle per transaction, so the repository can tell two
    // concurrent transactions apart — and so row locks taken inside one are
    // held until it settles, exactly like a real commit/rollback.
    const tx: FakeTx = { [TX_BRAND]: true, release: [] };
    try {
      return await fn(tx);
    } finally {
      for (const r of tx.release) r();
    }
  },
}));

const { CartService } = await import('../src/modules/cart/cart.service');

type Line = { variantId: string; quantity: number };
type Stock = { quantity: number; reservedQuantity: number };
type ProductState = { isActive: boolean; status: string; publishedAt: Date | null; variantActive: boolean };

const SELLABLE: ProductState = { isActive: true, status: 'published', publishedAt: new Date(), variantActive: true };

/**
 * In-memory stand-in for CartRepository. Only the methods mergeCart calls are
 * implemented, and every one of them asserts it was handed the transaction.
 */
class FakeRepo {
  txDb = 'db';
  carts = new Map<string, { id: string; userId?: string; guestId?: string; couponCode: string | null }>();
  items = new Map<string, Line[]>();
  saved = new Map<string, Line[]>();
  stock = new Map<string, Stock>();
  products = new Map<string, ProductState>();
  /** Counts how many merges actually got past the guest-cart lock. */
  deletes: string[] = [];

  /** Models `SELECT ... FOR UPDATE`: one holder per guest id at a time. */
  private rowLocks = new Map<string, Promise<void>>();

  private assertTx(tx: unknown): FakeTx {
    if (!tx || !(tx as FakeTx)[TX_BRAND]) throw new Error('repository call escaped the transaction');
    return tx as FakeTx;
  }

  /** Blocks until any transaction already holding `key` has settled. */
  private async acquire(tx: FakeTx, key: string) {
    while (this.rowLocks.has(key)) await this.rowLocks.get(key);
    let release!: () => void;
    this.rowLocks.set(key, new Promise<void>((res) => { release = res; }));
    tx.release.push(() => {
      this.rowLocks.delete(key);
      release();
    });
  }

  private row(variantId: string, quantity: number) {
    const p = this.products.get(variantId) ?? SELLABLE;
    return {
      item: { variantId, quantity },
      variant: { isActive: p.variantActive },
      product: { isActive: p.isActive, status: p.status, publishedAt: p.publishedAt },
    };
  }

  async lockByGuestTx(tx: unknown, guestId: string) {
    await this.acquire(this.assertTx(tx), `guest:${guestId}`);
    // Read only after the lock is held — a lock taken after the read would not
    // prevent anything, which is the whole point of this being FOR UPDATE.
    return [...this.carts.values()].filter((c) => c.guestId === guestId);
  }
  async findByUserTx(tx: unknown, userId: string) {
    this.assertTx(tx);
    return [...this.carts.values()].filter((c) => c.userId === userId);
  }
  async createTx(tx: unknown, d: { userId?: string; guestId?: string }) {
    this.assertTx(tx);
    const cart = { id: `cart_${this.carts.size + 1}`, ...d, couponCode: null };
    this.carts.set(cart.id, cart);
    this.items.set(cart.id, []);
    this.saved.set(cart.id, []);
    return [cart];
  }
  async getItemsTx(tx: unknown, cartId: string) {
    this.assertTx(tx);
    return (this.items.get(cartId) ?? []).map((l) => this.row(l.variantId, l.quantity));
  }
  async getSavedItemsTx(tx: unknown, cartId: string) {
    this.assertTx(tx);
    return (this.saved.get(cartId) ?? []).map((l) => this.row(l.variantId, l.quantity));
  }
  async getInventoriesTx(tx: unknown, variantIds: string[]) {
    this.assertTx(tx);
    return variantIds.filter((v) => this.stock.has(v)).map((v) => ({ variantId: v, ...this.stock.get(v)! }));
  }
  /** Mirrors the SQL upsert: insert `initial`, or add `delta` clamped to `cap`. */
  async upsertItemTx(tx: unknown, cartId: string, variantId: string, delta: number, initial: number, cap: number) {
    this.assertTx(tx);
    const lines = this.items.get(cartId)!;
    const existing = lines.find((l) => l.variantId === variantId);
    if (existing) existing.quantity = Math.min(existing.quantity + delta, cap);
    else lines.push({ variantId, quantity: Math.min(initial, cap) });
    return [{ quantity: lines.find((l) => l.variantId === variantId)!.quantity }];
  }
  async findSavedItemTx(tx: unknown, cartId: string, variantId: string) {
    this.assertTx(tx);
    return (this.saved.get(cartId) ?? []).filter((l) => l.variantId === variantId);
  }
  async addSavedItemTx(tx: unknown, d: { cartId: string; variantId: string; quantity: number }) {
    this.assertTx(tx);
    this.saved.get(d.cartId)!.push({ variantId: d.variantId, quantity: d.quantity });
  }
  async updateCartTx(tx: unknown, id: string, d: { couponCode?: string | null }) {
    this.assertTx(tx);
    Object.assign(this.carts.get(id)!, d);
  }
  async deleteCartTx(tx: unknown, id: string) {
    this.assertTx(tx);
    this.deletes.push(id);
    this.carts.delete(id);
    this.items.delete(id);
    this.saved.delete(id);
  }
}

let repo: FakeRepo;
let service: InstanceType<typeof CartService>;

/** Builds a service bound to the fake repo; getCart is stubbed to the raw lines. */
function makeService(r: FakeRepo) {
  const s = Object.create(CartService.prototype) as InstanceType<typeof CartService> & {
    repo: FakeRepo;
    getCart: (userId: string) => Promise<unknown>;
  };
  s.repo = r;
  s.getCart = async (userId: string) => {
    const cart = [...r.carts.values()].find((c) => c.userId === userId);
    return { id: cart?.id ?? null, items: cart ? r.items.get(cart.id) : [], couponCode: cart?.couponCode ?? null };
  };
  return s as InstanceType<typeof CartService>;
}

function seedGuest(lines: Line[], couponCode: string | null = null) {
  repo.carts.set('guest_cart', { id: 'guest_cart', guestId: 'g1', couponCode });
  repo.items.set('guest_cart', lines);
  repo.saved.set('guest_cart', []);
  for (const l of lines) repo.stock.set(l.variantId, { quantity: 100, reservedQuantity: 0 });
}

function seedUser(lines: Line[], couponCode: string | null = null) {
  repo.carts.set('user_cart', { id: 'user_cart', userId: 'u1', couponCode });
  repo.items.set('user_cart', lines);
  repo.saved.set('user_cart', []);
  for (const l of lines) repo.stock.set(l.variantId, { quantity: 100, reservedQuantity: 0 });
}

const itemsOf = (cartId: string) => repo.items.get(cartId) ?? [];

beforeEach(() => {
  repo = new FakeRepo();
  service = makeService(repo);
});

describe('cart merge — quantity rules', () => {
  it('Case A: disjoint carts union without touching quantities', async () => {
    seedGuest([{ variantId: 'A', quantity: 2 }, { variantId: 'B', quantity: 1 }]);
    seedUser([{ variantId: 'C', quantity: 1 }]);

    const res = await service.mergeCart('u1', 'g1');

    expect(itemsOf('user_cart')).toEqual([
      { variantId: 'C', quantity: 1 },
      { variantId: 'A', quantity: 2 },
      { variantId: 'B', quantity: 1 },
    ]);
    expect(res.merge.merged).toBe(true);
    expect(res.merge.removedItems).toEqual([]);
  });

  it('Case B: a variant on both sides sums — guest 2 + user 3 = 5', async () => {
    seedGuest([{ variantId: 'A', quantity: 2 }]);
    seedUser([{ variantId: 'A', quantity: 3 }]);

    await service.mergeCart('u1', 'g1');

    expect(itemsOf('user_cart')).toEqual([{ variantId: 'A', quantity: 5 }]);
  });

  it('clamps the sum to sellable stock and reports the line as adjusted', async () => {
    seedGuest([{ variantId: 'A', quantity: 5 }]);
    seedUser([{ variantId: 'A', quantity: 3 }]);
    repo.stock.set('A', { quantity: 6, reservedQuantity: 2 }); // 4 sellable

    const res = await service.mergeCart('u1', 'g1');

    expect(itemsOf('user_cart')).toEqual([{ variantId: 'A', quantity: 4 }]);
    expect(res.merge.adjustedItems).toEqual([
      { variantId: 'A', requestedQuantity: 5, finalQuantity: 4, reason: 'limited_stock' },
    ]);
  });

  it('never exceeds the per-line cap of 99', async () => {
    seedGuest([{ variantId: 'A', quantity: 60 }]);
    seedUser([{ variantId: 'A', quantity: 60 }]);

    await service.mergeCart('u1', 'g1');

    expect(itemsOf('user_cart')).toEqual([{ variantId: 'A', quantity: 99 }]);
  });

  it('creates a cart for a user who has none', async () => {
    seedGuest([{ variantId: 'A', quantity: 2 }]);

    const res = await service.mergeCart('u1', 'g1');

    const userCart = [...repo.carts.values()].find((c) => c.userId === 'u1');
    expect(userCart).toBeDefined();
    expect(itemsOf(userCart!.id)).toEqual([{ variantId: 'A', quantity: 2 }]);
    expect(res.merge.mergedItemCount).toBe(1);
  });
});

describe('cart merge — Case C: invalid guest lines', () => {
  it.each([
    ['product_inactive', { ...SELLABLE, isActive: false }],
    ['product_unpublished', { ...SELLABLE, status: 'draft' }],
    ['product_unpublished', { ...SELLABLE, publishedAt: null }],
    ['variant_unavailable', { ...SELLABLE, variantActive: false }],
  ])('drops a %s line without aborting the merge', async (reason, state) => {
    seedGuest([{ variantId: 'BAD', quantity: 1 }, { variantId: 'GOOD', quantity: 2 }]);
    seedUser([]);
    repo.products.set('BAD', state as ProductState);

    const res = await service.mergeCart('u1', 'g1');

    // The good line still lands — one bad item never fails the whole merge.
    expect(itemsOf('user_cart')).toEqual([{ variantId: 'GOOD', quantity: 2 }]);
    expect(res.merge.removedItems).toEqual([
      { variantId: 'BAD', requestedQuantity: 1, reason },
    ]);
  });

  it('drops an out-of-stock line and reports it', async () => {
    seedGuest([{ variantId: 'A', quantity: 2 }]);
    seedUser([]);
    repo.stock.set('A', { quantity: 3, reservedQuantity: 3 });

    const res = await service.mergeCart('u1', 'g1');

    expect(itemsOf('user_cart')).toEqual([]);
    expect(res.merge.removedItems).toEqual([
      { variantId: 'A', requestedQuantity: 2, reason: 'out_of_stock' },
    ]);
  });

  it('treats a variant with no inventory row as out of stock, not unlimited', async () => {
    seedGuest([{ variantId: 'A', quantity: 2 }]);
    seedUser([]);
    repo.stock.delete('A');

    const res = await service.mergeCart('u1', 'g1');

    expect(itemsOf('user_cart')).toEqual([]);
    expect(res.merge.removedItems[0]?.reason).toBe('out_of_stock');
  });
});

describe('cart merge — idempotency', () => {
  it('a second merge does not double quantities', async () => {
    seedGuest([{ variantId: 'A', quantity: 2 }]);
    seedUser([{ variantId: 'A', quantity: 1 }]);

    await service.mergeCart('u1', 'g1');
    const afterFirst = [...itemsOf('user_cart')];
    const second = await service.mergeCart('u1', 'g1');

    expect(itemsOf('user_cart')).toEqual(afterFirst);
    expect(itemsOf('user_cart')).toEqual([{ variantId: 'A', quantity: 3 }]);
    expect(second.merge.merged).toBe(false);
    expect(repo.deletes).toEqual(['guest_cart']);
  });

  it('two concurrent merges apply the guest quantities exactly once', async () => {
    seedGuest([{ variantId: 'A', quantity: 2 }]);
    seedUser([{ variantId: 'A', quantity: 1 }]);

    // The fake lock is synchronous, which models the serialisation FOR UPDATE
    // provides: whichever transaction commits first deletes the guest cart, and
    // the other finds nothing to merge.
    const [first, second] = await Promise.all([
      service.mergeCart('u1', 'g1'),
      service.mergeCart('u1', 'g1'),
    ]);

    expect(itemsOf('user_cart')).toEqual([{ variantId: 'A', quantity: 3 }]);
    expect([first.merge.merged, second.merge.merged].filter(Boolean)).toHaveLength(1);
  });

  it('is a no-op when the guest cart does not exist', async () => {
    seedUser([{ variantId: 'A', quantity: 1 }]);

    const res = await service.mergeCart('u1', 'unknown-guest');

    expect(itemsOf('user_cart')).toEqual([{ variantId: 'A', quantity: 1 }]);
    expect(res.merge).toMatchObject({ merged: false, mergedItemCount: 0 });
  });
});

describe('cart merge — coupon and saved items', () => {
  it("promotes the guest coupon only when the user's cart has none", async () => {
    seedGuest([{ variantId: 'A', quantity: 1 }], 'GUEST10');
    seedUser([]);

    const res = await service.mergeCart('u1', 'g1');

    expect(repo.carts.get('user_cart')?.couponCode).toBe('GUEST10');
    expect(res.merge.couponPromoted).toBe(true);
  });

  it("keeps the user's own coupon", async () => {
    seedGuest([{ variantId: 'A', quantity: 1 }], 'GUEST10');
    seedUser([], 'MINE20');

    const res = await service.mergeCart('u1', 'g1');

    expect(repo.carts.get('user_cart')?.couponCode).toBe('MINE20');
    expect(res.merge.couponPromoted).toBe(false);
  });

  it('carries saved-for-later items across, skipping duplicates', async () => {
    seedGuest([]);
    seedUser([]);
    repo.saved.set('guest_cart', [{ variantId: 'S1', quantity: 1 }, { variantId: 'S2', quantity: 1 }]);
    repo.saved.set('user_cart', [{ variantId: 'S1', quantity: 1 }]);

    const res = await service.mergeCart('u1', 'g1');

    expect(repo.saved.get('user_cart')).toEqual([
      { variantId: 'S1', quantity: 1 },
      { variantId: 'S2', quantity: 1 },
    ]);
    expect(res.merge.mergedSavedCount).toBe(1);
  });

  it('keeps an out-of-stock saved item — saved-for-later is not a purchase', async () => {
    seedGuest([]);
    seedUser([]);
    repo.saved.set('guest_cart', [{ variantId: 'S1', quantity: 1 }]);
    repo.stock.set('S1', { quantity: 0, reservedQuantity: 0 });

    await service.mergeCart('u1', 'g1');

    expect(repo.saved.get('user_cart')).toEqual([{ variantId: 'S1', quantity: 1 }]);
  });
});
