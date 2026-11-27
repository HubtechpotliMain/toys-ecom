import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import {
  brands,
  cartItems,
  cartSavedItems,
  carts,
  createDatabase,
  inventory,
  productImages,
  productVariants,
  products,
  type DbTransaction,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

/** Anything that can run the cart item queries: the pool or an open transaction. */
type CartQueryRunner = DbTransaction | ReturnType<typeof createDatabase>["db"];

@Injectable()
export class CartRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }
  /** Transaction-bound database — safe to pass to withTransaction for nested operations. */
  get txDb() { return this.drizzle.db; }

  findByUser(userId: string) { return this.db.select().from(carts).where(eq(carts.userId, userId)).limit(1); }
  findByGuest(guestId: string) { return this.db.select().from(carts).where(eq(carts.guestId, guestId)).limit(1); }
  findById(id: string) { return this.db.select().from(carts).where(eq(carts.id, id)).limit(1); }
  create(d: typeof carts.$inferInsert) { return this.db.insert(carts).values(d).returning(); }
  updateCart(id: string, d: Partial<typeof carts.$inferInsert>) {
    return this.db.update(carts).set({ ...d, updatedAt: new Date() }).where(eq(carts.id, id)).returning();
  }
  deleteCart(id: string) { return this.db.delete(carts).where(eq(carts.id, id)); }

  getItems(cartId: string) {
    return this.db
      .select({ item: cartItems, variant: productVariants, product: products, brand: brands })
      .from(cartItems)
      .innerJoin(productVariants, eq(cartItems.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id))
      .leftJoin(brands, eq(products.brandId, brands.id))
      .where(eq(cartItems.cartId, cartId));
  }

  getSavedItems(cartId: string) {
    return this.db
      .select({ item: cartSavedItems, variant: productVariants, product: products })
      .from(cartSavedItems)
      .innerJoin(productVariants, eq(cartSavedItems.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(eq(cartSavedItems.cartId, cartId));
  }

  getVariantWithProduct(variantId: string) {
    return this.db
      .select({ variant: productVariants, product: products, brand: brands })
      .from(productVariants)
      .innerJoin(products, eq(productVariants.productId, products.id))
      .leftJoin(brands, eq(products.brandId, brands.id))
      .where(eq(productVariants.id, variantId));
  }

  findItem(cartId: string, variantId: string) {
    return this.db.select().from(cartItems).where(and(eq(cartItems.cartId, cartId), eq(cartItems.variantId, variantId))).limit(1);
  }

  findItemById(id: string, cartId: string) {
    return this.db.select().from(cartItems).where(and(eq(cartItems.id, id), eq(cartItems.cartId, cartId))).limit(1);
  }

  findSavedItem(cartId: string, variantId: string) {
    return this.db.select().from(cartSavedItems).where(and(eq(cartSavedItems.cartId, cartId), eq(cartSavedItems.variantId, variantId))).limit(1);
  }

  findSavedItemById(id: string, cartId: string) {
    return this.db.select().from(cartSavedItems).where(and(eq(cartSavedItems.id, id), eq(cartSavedItems.cartId, cartId))).limit(1);
  }

  addItem(d: typeof cartItems.$inferInsert) { return this.db.insert(cartItems).values(d).returning(); }
  addSavedItem(d: typeof cartSavedItems.$inferInsert) { return this.db.insert(cartSavedItems).values(d).returning(); }

  /**
   * Atomic upsert outside of a transaction context (uses `this.db`).
   */
  upsertItem(cartId: string, variantId: string, delta: number, initialQty: number, maxQty: number) {
    return this._upsertItem(this.db, cartId, variantId, delta, initialQty, maxQty);
  }

  updateItem(id: string, qty: number, cartId: string) {
    return this.db.update(cartItems).set({ quantity: qty, updatedAt: new Date() }).where(and(eq(cartItems.id, id), eq(cartItems.cartId, cartId)));
  }

  updateSavedItem(id: string, qty: number, cartId: string) {
    return this.db.update(cartSavedItems).set({ quantity: qty, updatedAt: new Date() }).where(and(eq(cartSavedItems.id, id), eq(cartSavedItems.cartId, cartId)));
  }

  removeItem(id: string, cartId: string) { return this.db.delete(cartItems).where(and(eq(cartItems.id, id), eq(cartItems.cartId, cartId))); }
  removeSavedItem(id: string, cartId: string) { return this.db.delete(cartSavedItems).where(and(eq(cartSavedItems.id, id), eq(cartSavedItems.cartId, cartId))); }
  clearItems(cartId: string) { return this.db.delete(cartItems).where(eq(cartItems.cartId, cartId)); }
  clearSavedItems(cartId: string) { return this.db.delete(cartSavedItems).where(eq(cartSavedItems.cartId, cartId)); }

  getProductImage(productId: string) {
    return this.db.select().from(productImages).where(eq(productImages.productId, productId)).orderBy(asc(productImages.sortOrder)).limit(1);
  }

  getProductImages(productIds: string[]) {
    if (!productIds.length) return Promise.resolve([]);
    return this.db
      .select()
      .from(productImages)
      .where(inArray(productImages.productId, productIds))
      .orderBy(asc(productImages.productId), asc(productImages.sortOrder));
  }

  getInventory(variantId: string) {
    return this.db.select().from(inventory).where(eq(inventory.variantId, variantId)).limit(1);
  }

  getInventories(variantIds: string[]) {
    if (!variantIds.length) return Promise.resolve([]);
    return this.db.select().from(inventory).where(inArray(inventory.variantId, variantIds));
  }

  // ─── Transaction-scoped variants (used by mergeCart) ──────────────────────

  private _itemsQuery(qb: CartQueryRunner, cartId: string) {
    return qb
      .select({ item: cartItems, variant: productVariants, product: products, brand: brands })
      .from(cartItems)
      .innerJoin(productVariants, eq(cartItems.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id))
      .leftJoin(brands, eq(products.brandId, brands.id))
      .where(eq(cartItems.cartId, cartId));
  }

  private _savedItemsQuery(qb: CartQueryRunner, cartId: string) {
    return qb
      .select({ item: cartSavedItems, variant: productVariants, product: products })
      .from(cartSavedItems)
      .innerJoin(productVariants, eq(cartSavedItems.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(eq(cartSavedItems.cartId, cartId));
  }

  findByGuestTx(tx: DbTransaction, guestId: string) {
    return tx.select().from(carts).where(eq(carts.guestId, guestId)).limit(1);
  }

  /**
   * Row-locking guest lookup — the idempotency primitive for mergeCart.
   *
   * Two concurrent merges (double-submit, two tabs, a retry after a proxy
   * timeout) both used to read the same guest cart and both add its
   * quantities, doubling the shopper's cart. FOR UPDATE serialises them: the
   * second transaction blocks here until the first commits, and by then the
   * guest cart row is deleted, so the second sees nothing and no-ops.
   */
  lockByGuestTx(tx: DbTransaction, guestId: string) {
    return tx.select().from(carts).where(eq(carts.guestId, guestId)).limit(1).for('update');
  }

  findByUserTx(tx: DbTransaction, userId: string) {
    return tx.select().from(carts).where(eq(carts.userId, userId)).limit(1);
  }

  createTx(tx: DbTransaction, d: typeof carts.$inferInsert) {
    return tx.insert(carts).values(d).returning();
  }

  getItemsTx(tx: DbTransaction, cartId: string) {
    return this._itemsQuery(tx, cartId);
  }

  getSavedItemsTx(tx: DbTransaction, cartId: string) {
    return this._savedItemsQuery(tx, cartId);
  }

  findItemTx(tx: DbTransaction, cartId: string, variantId: string) {
    return tx.select().from(cartItems).where(and(eq(cartItems.cartId, cartId), eq(cartItems.variantId, variantId))).limit(1);
  }

  addItemTx(tx: DbTransaction, d: typeof cartItems.$inferInsert) {
    return tx.insert(cartItems).values(d).returning();
  }

  updateItemTx(tx: DbTransaction, id: string, qty: number, cartId: string) {
    return tx.update(cartItems).set({ quantity: qty, updatedAt: new Date() }).where(and(eq(cartItems.id, id), eq(cartItems.cartId, cartId)));
  }

  findSavedItemTx(tx: DbTransaction, cartId: string, variantId: string) {
    return tx.select().from(cartSavedItems).where(and(eq(cartSavedItems.cartId, cartId), eq(cartSavedItems.variantId, variantId))).limit(1);
  }

  addSavedItemTx(tx: DbTransaction, d: typeof cartSavedItems.$inferInsert) {
    return tx.insert(cartSavedItems).values(d).returning();
  }

  updateCartTx(tx: DbTransaction, id: string, d: Partial<typeof carts.$inferInsert>) {
    return tx.update(carts).set({ ...d, updatedAt: new Date() }).where(eq(carts.id, id)).returning();
  }

  _upsertItem(tx: CartQueryRunner, cartId: string, variantId: string, delta: number, initialQty: number, maxQty: number) {
    const safeInitial = Math.min(initialQty, maxQty);
    return tx
      .insert(cartItems)
      .values({ cartId, variantId, quantity: safeInitial })
      .onConflictDoUpdate({
        target: [cartItems.cartId, cartItems.variantId],
        set: {
          quantity: sql`CASE WHEN ${cartItems.quantity} >= ${maxQty} THEN ${maxQty} ELSE LEAST(${cartItems.quantity} + ${delta}, ${maxQty}) END`,
          updatedAt: new Date(),
        },
      })
      .returning();
  }

  upsertItemTx(tx: DbTransaction, cartId: string, variantId: string, delta: number, initialQty: number, maxQty: number) {
    return this._upsertItem(tx, cartId, variantId, delta, initialQty, maxQty);
  }

  deleteCartTx(tx: DbTransaction, id: string) {
    return tx.delete(carts).where(eq(carts.id, id));
  }

  getInventoriesTx(tx: DbTransaction, variantIds: string[]) {
    if (!variantIds.length) return Promise.resolve([]);
    return tx.select().from(inventory).where(inArray(inventory.variantId, variantIds));
  }
}
