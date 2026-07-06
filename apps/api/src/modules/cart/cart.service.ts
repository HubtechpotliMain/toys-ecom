import { Injectable, NotFoundException } from '@nestjs/common';
import { parseMoney, roundMoney } from '@repo/utils';
import { CartRepository } from './cart.repository';
import { InventoryService } from '../inventory/inventory.service';

@Injectable()
export class CartService {
  constructor(private readonly repo: CartRepository, private readonly inventory: InventoryService) {}

  private async resolveCart(userId?: string, guestId?: string) {
    if (userId) { const [c] = await this.repo.findByUser(userId); if (c) return c; const [n] = await this.repo.create({ userId }); return n!; }
    if (guestId) { const [c] = await this.repo.findByGuest(guestId); if (c) return c; const [n] = await this.repo.create({ guestId }); return n!; }
    throw new NotFoundException('Cart not found');
  }

  async getCart(userId?: string, guestId?: string) {
    const cart = await this.resolveCart(userId, guestId);
    const rows = await this.repo.getItems(cart.id);
    let subtotal = 0;
    const items = await Promise.all(rows.map(async (r) => {
      const price = parseMoney(r.variant.price);
      subtotal += price * r.item.quantity;
      const [img] = await this.repo.getProductImage(r.product.id);
      return { id: r.item.id, variantId: r.variant.id, productName: r.product.name, variantAttributes: r.variant.attributes as Record<string, string>, price: r.variant.price, quantity: r.item.quantity, imageUrl: img?.url ?? null };
    }));
    return { id: cart.id, items, subtotal: roundMoney(subtotal).toFixed(2), itemCount: items.reduce((s, i) => s + i.quantity, 0) };
  }

  async addItem(variantId: string, quantity: number, userId?: string, guestId?: string) {
    const cart = await this.resolveCart(userId, guestId);
    const [existing] = await this.repo.findItem(cart.id, variantId);
    if (existing) await this.repo.updateItem(existing.id, existing.quantity + quantity);
    else await this.repo.addItem({ cartId: cart.id, variantId, quantity });
    return this.getCart(userId, guestId);
  }

  async updateItem(itemId: string, quantity: number, userId?: string, guestId?: string) {
    await this.repo.updateItem(itemId, quantity);
    return this.getCart(userId, guestId);
  }

  async removeItem(itemId: string, userId?: string, guestId?: string) {
    await this.repo.removeItem(itemId);
    return this.getCart(userId, guestId);
  }

  async mergeCart(userId: string, guestId: string) {
    const [guestCart] = await this.repo.findByGuest(guestId);
    if (!guestCart) return this.getCart(userId);
    const userCart = await this.resolveCart(userId);
    const guestItems = await this.repo.getItems(guestCart.id);
    for (const row of guestItems) {
      const [existing] = await this.repo.findItem(userCart.id, row.item.variantId);
      if (existing) await this.repo.updateItem(existing.id, existing.quantity + row.item.quantity);
      else await this.repo.addItem({ cartId: userCart.id, variantId: row.item.variantId, quantity: row.item.quantity });
    }
    return this.getCart(userId);
  }
}
