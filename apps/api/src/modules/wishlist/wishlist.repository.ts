import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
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

  findByUser(userId: string) { return this.db.select().from(wishlists).where(eq(wishlists.userId, userId)).limit(1); }
  findByShareToken(token: string) { return this.db.select().from(wishlists).where(and(eq(wishlists.shareToken, token), eq(wishlists.isPublic, true))).limit(1); }
  create(userId: string) { return this.db.insert(wishlists).values({ userId }).returning(); }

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
    return this.db.select().from(wishlistItems).where(and(eq(wishlistItems.wishlistId, wishlistId), eq(wishlistItems.variantId, variantId))).limit(1);
  }

  findItemById(id: string) { return this.db.select().from(wishlistItems).where(eq(wishlistItems.id, id)).limit(1); }

  addItem(d: typeof wishlistItems.$inferInsert) { return this.db.insert(wishlistItems).values(d).returning(); }
  removeItem(id: string) { return this.db.delete(wishlistItems).where(eq(wishlistItems.id, id)); }
  clearItems(wishlistId: string) { return this.db.delete(wishlistItems).where(eq(wishlistItems.wishlistId, wishlistId)); }

  getProductImage(productId: string) {
    return this.db.select().from(productImages).where(eq(productImages.productId, productId)).orderBy(asc(productImages.sortOrder)).limit(1);
  }

  getVariant(variantId: string) {
    return this.db.select().from(productVariants).where(eq(productVariants.id, variantId)).limit(1);
  }

  getInventory(variantId: string) {
    return this.db.select().from(inventory).where(eq(inventory.variantId, variantId)).limit(1);
  }
}
