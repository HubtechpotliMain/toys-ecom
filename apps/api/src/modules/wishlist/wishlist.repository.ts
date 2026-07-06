import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { createDatabase, productVariants, products, wishlistItems, wishlists } from '@repo/db';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class WishlistRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  findByUser(userId: string) { return this.db.select().from(wishlists).where(eq(wishlists.userId, userId)).limit(1); }
  create(userId: string) { return this.db.insert(wishlists).values({ userId }).returning(); }
  getItems(wishlistId: string) {
    return this.db.select({ item: wishlistItems, variant: productVariants, product: products })
      .from(wishlistItems).innerJoin(productVariants, eq(wishlistItems.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id)).where(eq(wishlistItems.wishlistId, wishlistId));
  }
  findItem(wishlistId: string, variantId: string) { return this.db.select().from(wishlistItems).where(and(eq(wishlistItems.wishlistId, wishlistId), eq(wishlistItems.variantId, variantId))).limit(1); }
  addItem(d: typeof wishlistItems.$inferInsert) { return this.db.insert(wishlistItems).values(d).returning(); }
  removeItem(id: string) { return this.db.delete(wishlistItems).where(eq(wishlistItems.id, id)); }
}
