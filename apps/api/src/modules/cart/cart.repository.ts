import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { cartItems, carts, createDatabase, productImages, productVariants, products } from '@repo/db';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class CartRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  findByUser(userId: string) { return this.db.select().from(carts).where(eq(carts.userId, userId)).limit(1); }
  findByGuest(guestId: string) { return this.db.select().from(carts).where(eq(carts.guestId, guestId)).limit(1); }
  create(d: typeof carts.$inferInsert) { return this.db.insert(carts).values(d).returning(); }
  updateCart(id: string, d: Partial<typeof carts.$inferInsert>) { return this.db.update(carts).set({ ...d, updatedAt: new Date() }).where(eq(carts.id, id)); }

  getItems(cartId: string) {
    return this.db.select({ item: cartItems, variant: productVariants, product: products })
      .from(cartItems).innerJoin(productVariants, eq(cartItems.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id)).where(eq(cartItems.cartId, cartId));
  }

  findItem(cartId: string, variantId: string) { return this.db.select().from(cartItems).where(and(eq(cartItems.cartId, cartId), eq(cartItems.variantId, variantId))).limit(1); }
  addItem(d: typeof cartItems.$inferInsert) { return this.db.insert(cartItems).values(d).returning(); }
  updateItem(id: string, qty: number) { return this.db.update(cartItems).set({ quantity: qty, updatedAt: new Date() }).where(eq(cartItems.id, id)); }
  removeItem(id: string) { return this.db.delete(cartItems).where(eq(cartItems.id, id)); }
  getProductImage(productId: string) { return this.db.select().from(productImages).where(eq(productImages.productId, productId)).limit(1); }
}
