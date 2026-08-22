import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNotNull, sql } from 'drizzle-orm';
import {
  brands,
  createDatabase,
  productImages,
  productVariants,
  products,
  wishlistItems,
  wishlists,
  inventory,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class WishlistRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  findByUser(userId: string) {
    return this.db.select().from(wishlists).where(eq(wishlists.userId, userId)).limit(1);
  }

  findByGuest(guestId: string) {
    return this.db.select().from(wishlists).where(eq(wishlists.guestId, guestId)).limit(1);
  }

  findByShareToken(token: string) {
    return this.db
      .select()
      .from(wishlists)
      .where(and(eq(wishlists.shareToken, token), eq(wishlists.isPublic, true)))
      .limit(1);
  }

  create(opts: { userId?: string; guestId?: string }) {
    return this.db
      .insert(wishlists)
      .values({
        userId: opts.userId ?? null,
        guestId: opts.guestId ?? null,
      })
      .returning();
  }

  /** Attach guest wishlist to user (or merge items) */
  async attachGuestToUser(guestWishlistId: string, userId: string) {
    return this.db
      .update(wishlists)
      .set({ userId, guestId: null, updatedAt: new Date() })
      .where(eq(wishlists.id, guestWishlistId))
      .returning();
  }

  getItems(wishlistId: string) {
    return this.db
      .select({ item: wishlistItems, variant: productVariants, product: products, brand: brands })
      .from(wishlistItems)
      .innerJoin(productVariants, eq(wishlistItems.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id))
      .leftJoin(brands, eq(products.brandId, brands.id))
      .where(eq(wishlistItems.wishlistId, wishlistId));
  }

  findItem(wishlistId: string, variantId: string) {
    return this.db
      .select()
      .from(wishlistItems)
      .where(and(eq(wishlistItems.wishlistId, wishlistId), eq(wishlistItems.variantId, variantId)))
      .limit(1);
  }

  /**
   * Scoped to `wishlistId` — the caller's own resolved wishlist — so an item
   * UUID belonging to a different user's wishlist can never be read/mutated
   * (IDOR).
   */
  findItemById(id: string, wishlistId: string) {
    return this.db
      .select()
      .from(wishlistItems)
      .where(and(eq(wishlistItems.id, id), eq(wishlistItems.wishlistId, wishlistId)))
      .limit(1);
  }

  addItem(d: typeof wishlistItems.$inferInsert) {
    return this.db.insert(wishlistItems).values(d).onConflictDoNothing().returning();
  }

  removeItem(id: string, wishlistId: string) {
    return this.db
      .delete(wishlistItems)
      .where(and(eq(wishlistItems.id, id), eq(wishlistItems.wishlistId, wishlistId)));
  }

  clearItems(wishlistId: string) {
    return this.db.delete(wishlistItems).where(eq(wishlistItems.wishlistId, wishlistId));
  }

  moveItems(fromWishlistId: string, toWishlistId: string) {
    return this.db.execute(sql`
      INSERT INTO wishlist_items (wishlist_id, variant_id, price_at_add, notify_price_drop, notify_back_in_stock)
      SELECT ${toWishlistId}, variant_id, price_at_add, notify_price_drop, notify_back_in_stock
      FROM wishlist_items WHERE wishlist_id = ${fromWishlistId}
      ON CONFLICT (wishlist_id, variant_id) DO NOTHING
    `);
  }

  deleteWishlist(id: string) {
    return this.db.delete(wishlists).where(eq(wishlists.id, id));
  }

  getProductImage(productId: string) {
    return this.db
      .select()
      .from(productImages)
      .where(eq(productImages.productId, productId))
      .orderBy(asc(productImages.sortOrder))
      .limit(1);
  }

  getVariant(variantId: string) {
    return this.db.select().from(productVariants).where(eq(productVariants.id, variantId)).limit(1);
  }

  getInventory(variantId: string) {
    return this.db.select().from(inventory).where(eq(inventory.variantId, variantId)).limit(1);
  }

  countGuestWishlists() {
    return this.db.select({ total: sql<number>`count(*)` }).from(wishlists).where(isNotNull(wishlists.guestId));
  }
}
