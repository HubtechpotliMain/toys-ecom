import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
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
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class CartRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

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

  /**
   * Scoped to `cartId` — the caller's own resolved cart — so an item UUID
   * belonging to a different user's cart can never be read/mutated (IDOR).
   */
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
}
