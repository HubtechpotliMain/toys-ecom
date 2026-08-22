import { BadRequestException, Injectable, NotFoundException, Optional, Inject, forwardRef } from '@nestjs/common';
import type { WishlistItem } from '@repo/types';
import { parseMoney } from '@repo/utils';
import { WishlistRepository } from './wishlist.repository';
import { CartService } from '../cart/cart.service';
import { CatalogRepository } from '../catalog/catalog.repository';
import { ProductAnalyticsService } from '../plm/intelligence/product-analytics.service';
import { CxEventPublisher } from '../cx/events/cx-event.publisher';

@Injectable()
export class WishlistService {
  constructor(
    private readonly repo: WishlistRepository,
    private readonly catalog: CatalogRepository,
    private readonly cart: CartService,
    private readonly analytics: ProductAnalyticsService,
    @Optional() @Inject(forwardRef(() => CxEventPublisher))
    private readonly cxEvents?: CxEventPublisher,
  ) {}

  private async getWishlist(userId?: string, guestId?: string) {
    if (userId) {
      const [w] = await this.repo.findByUser(userId);
      if (w) return w;
      const [n] = await this.repo.create({ userId });
      return n!;
    }
    if (guestId) {
      const [w] = await this.repo.findByGuest(guestId);
      if (w) return w;
      const [n] = await this.repo.create({ guestId });
      return n!;
    }
    throw new BadRequestException('Authentication or guest id required');
  }

  private async stockInfo(variantId: string) {
    const [inv] = await this.repo.getInventory(variantId);
    const available = inv ? Math.max(0, inv.quantity - inv.reservedQuantity) : 0;
    const threshold = inv?.lowStockThreshold ?? 5;
    return { available, lowStock: available > 0 && available <= threshold, inStock: available > 0 };
  }

  private async mapItem(
    row: Awaited<ReturnType<WishlistRepository['getItems']>>[number],
    cardByProductId: Map<string, Awaited<ReturnType<CatalogRepository['mapToCardViews']>>[number]>,
  ): Promise<WishlistItem> {
    const stock = await this.stockInfo(row.variant.id);
    const price = parseMoney(row.variant.price);
    const priceAtAdd = row.item.priceAtAdd ? parseMoney(row.item.priceAtAdd) : null;
    let offerBadge: string | null = null;
    if (priceAtAdd != null && price < priceAtAdd) {
      offerBadge = `Price dropped ₹${Math.round(priceAtAdd - price)}`;
    }
    const card = cardByProductId.get(row.product.id);
    if (!card) {
      throw new NotFoundException(`Product ${row.product.id} not found`);
    }
    return {
      id: row.item.id,
      variantId: row.variant.id,
      variantAttributes: (row.variant.attributes ?? {}) as Record<string, string>,
      addedAt: row.item.createdAt?.toISOString() ?? new Date().toISOString(),
      priceAtAdd: row.item.priceAtAdd,
      offerBadge,
      lowStock: stock.lowStock,
      card,
    };
  }

  async list(userId?: string, guestId?: string) {
    const w = await this.getWishlist(userId, guestId);
    const rows = await this.repo.getItems(w.id);
    if (!rows.length) return [];
    const cards = await this.catalog.mapToCardViews(rows.map((r) => r.product));
    const cardByProductId = new Map(cards.map((c) => [c.id, c]));
    return Promise.all(rows.map((r) => this.mapItem(r, cardByProductId)));
  }

  async add(variantId: string, userId?: string, guestId?: string) {
    const w = await this.getWishlist(userId, guestId);
    const [existing] = await this.repo.findItem(w.id, variantId);
    if (!existing) {
      const [variant] = await this.repo.getVariant(variantId);
      await this.repo.addItem({
        wishlistId: w.id,
        variantId,
        priceAtAdd: variant?.price ?? null,
      });
      void this.analytics.recordWishlist(variantId);
      this.cxEvents?.emit({
        eventType: 'wishlist.added',
        userId,
        guestId,
        payload: { variantId, productId: variant?.productId },
      });
    }
    return this.list(userId, guestId);
  }

  async remove(itemId: string, userId?: string, guestId?: string) {
    const w = await this.getWishlist(userId, guestId);
    await this.repo.removeItem(itemId, w.id);
    this.cxEvents?.emit({
      eventType: 'wishlist.removed',
      userId,
      guestId,
      payload: { itemId },
    });
    return this.list(userId, guestId);
  }

  async clear(userId?: string, guestId?: string) {
    const w = await this.getWishlist(userId, guestId);
    await this.repo.clearItems(w.id);
    return [];
  }

  async moveToCart(itemId: string, userId?: string, guestId?: string) {
    const w = await this.getWishlist(userId, guestId);
    const [item] = await this.repo.findItemById(itemId, w.id);
    if (!item) throw new NotFoundException('Wishlist item not found');
    await this.cart.addItem(item.variantId, 1, userId, guestId);
    await this.repo.removeItem(itemId, w.id);
    return this.list(userId, guestId);
  }

  /** Merge guest wishlist (by guestId) + optional variantIds into user wishlist */
  async merge(userId: string, variantIds: string[] = [], guestId?: string) {
    const userWl = await this.getWishlist(userId);

    if (guestId) {
      const [guestWl] = await this.repo.findByGuest(guestId);
      if (guestWl && guestWl.id !== userWl.id) {
        await this.repo.moveItems(guestWl.id, userWl.id);
        await this.repo.deleteWishlist(guestWl.id);
      }
    }

    for (const variantId of variantIds) {
      const [existing] = await this.repo.findItem(userWl.id, variantId);
      if (!existing) {
        await this.repo.addItem({ wishlistId: userWl.id, variantId });
      }
    }

    this.cxEvents?.emit({
      eventType: 'wishlist.shared',
      userId,
      guestId,
      payload: { action: 'merge', count: variantIds.length },
    });

    return this.list(userId);
  }

  async getByShareToken(token: string) {
    const [w] = await this.repo.findByShareToken(token);
    if (!w) throw new NotFoundException('Wishlist not found');
    const rows = await this.repo.getItems(w.id);
    if (!rows.length) return [];
    const cards = await this.catalog.mapToCardViews(rows.map((r) => r.product));
    const cardByProductId = new Map(cards.map((c) => [c.id, c]));
    return Promise.all(rows.map((r) => this.mapItem(r, cardByProductId)));
  }
}
