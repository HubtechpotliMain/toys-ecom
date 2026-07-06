import { Injectable } from '@nestjs/common';
import { WishlistRepository } from './wishlist.repository';

@Injectable()
export class WishlistService {
  constructor(private readonly repo: WishlistRepository) {}

  private async getWishlist(userId: string) {
    const [w] = await this.repo.findByUser(userId);
    if (w) return w;
    const [n] = await this.repo.create(userId);
    return n!;
  }

  async list(userId: string) {
    const w = await this.getWishlist(userId);
    const rows = await this.repo.getItems(w.id);
    return rows.map((r) => ({ id: r.item.id, variantId: r.variant.id, productName: r.product.name, price: r.variant.price, attributes: r.variant.attributes }));
  }

  async add(userId: string, variantId: string) {
    const w = await this.getWishlist(userId);
    const [existing] = await this.repo.findItem(w.id, variantId);
    if (!existing) await this.repo.addItem({ wishlistId: w.id, variantId });
    return this.list(userId);
  }

  async remove(userId: string, itemId: string) {
    await this.repo.removeItem(itemId);
    return this.list(userId);
  }
}
