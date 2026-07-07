import { Injectable, NotFoundException } from '@nestjs/common';
import type { WishlistItem } from '@repo/types';
import { parseMoney } from '@repo/utils';
import { WishlistRepository } from './wishlist.repository';
import { CartService } from '../cart/cart.service';
import { ProductAnalyticsService } from '../plm/intelligence/product-analytics.service';

@Injectable()
export class WishlistService {
  constructor(
    private readonly repo: WishlistRepository,
    private readonly cart: CartService,
    private readonly analytics: ProductAnalyticsService,
  ) {}

  private async getWishlist(userId: string) {
    const [w] = await this.repo.findByUser(userId);
    if (w) return w;
    const [n] = await this.repo.create(userId);
    return n!;
  }

  private async stockInfo(variantId: string) {
    const [inv] = await this.repo.getInventory(variantId);
    const available = inv ? Math.max(0, inv.quantity - inv.reservedQuantity) : 0;
    const threshold = inv?.lowStockThreshold ?? 5;
    return { available, lowStock: available > 0 && available <= threshold, inStock: available > 0 };
  }

  private async mapItem(row: Awaited<ReturnType<WishlistRepository['getItems']>>[number]): Promise<WishlistItem> {
    const stock = await this.stockInfo(row.variant.id);
    const [img] = await this.repo.getProductImage(row.product.id);
    const rating = row.product.averageRating ? parseFloat(row.product.averageRating) : null;
    const price = parseMoney(row.variant.price);
    const priceAtAdd = row.item.priceAtAdd ? parseMoney(row.item.priceAtAdd) : null;
    let offerBadge: string | null = null;
    if (priceAtAdd != null && price < priceAtAdd) {
      offerBadge = `Price dropped ₹${Math.round(priceAtAdd - price)}`;
    }
    return {
      id: row.item.id,
      variantId: row.variant.id,
      productId: row.product.id,
      productName: row.product.name,
      productSlug: row.product.slug,
      price: row.variant.price,
      compareAtPrice: row.variant.compareAtPrice ?? row.product.compareAtPrice,
      variantAttributes: (row.variant.attributes ?? {}) as Record<string, string>,
      imageUrl: img?.url ?? null,
      brandName: row.brand?.name ?? null,
      inStock: stock.inStock,
      lowStock: stock.lowStock,
      rating,
      reviewCount: row.product.reviewCount ?? 0,
      addedAt: row.item.createdAt?.toISOString() ?? new Date().toISOString(),
      priceAtAdd: row.item.priceAtAdd,
      offerBadge,
    };
  }

  async list(userId: string) {
    const w = await this.getWishlist(userId);
    const rows = await this.repo.getItems(w.id);
    return Promise.all(rows.map((r) => this.mapItem(r)));
  }

  async add(userId: string, variantId: string) {
    const w = await this.getWishlist(userId);
    const [existing] = await this.repo.findItem(w.id, variantId);
    if (!existing) {
      const [variant] = await this.repo.getVariant(variantId);
      await this.repo.addItem({
        wishlistId: w.id,
        variantId,
        priceAtAdd: variant?.price ?? null,
      });
      void this.analytics.recordWishlist(variantId);
    }
    return this.list(userId);
  }

  async remove(userId: string, itemId: string) {
    await this.repo.removeItem(itemId);
    return this.list(userId);
  }

  async clear(userId: string) {
    const w = await this.getWishlist(userId);
    await this.repo.clearItems(w.id);
    return [];
  }

  async moveToCart(userId: string, itemId: string) {
    const [item] = await this.repo.findItemById(itemId);
    if (!item) throw new NotFoundException('Wishlist item not found');
    await this.cart.addItem(item.variantId, 1, userId);
    await this.repo.removeItem(itemId);
    return this.list(userId);
  }

  async merge(userId: string, variantIds: string[]) {
    const w = await this.getWishlist(userId);
    for (const variantId of variantIds) {
      const [existing] = await this.repo.findItem(w.id, variantId);
      if (!existing) {
        await this.repo.addItem({ wishlistId: w.id, variantId });
      }
    }
    return this.list(userId);
  }

  async getByShareToken(token: string) {
    const [w] = await this.repo.findByShareToken(token);
    if (!w) throw new NotFoundException('Wishlist not found');
    const rows = await this.repo.getItems(w.id);
    return Promise.all(rows.map((r) => this.mapItem(r)));
  }
}
