import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, Optional, Inject, forwardRef, HttpException } from '@nestjs/common';
import type {
  Cart,
  CartItem,
  CartMergeAdjustedItem,
  CartMergeRemovedItem,
  CartMergeResult,
  CartMergeSummary,
  CartPreviewInput,
  CartTotals,
  CheckoutView,
  SavedCartItem,
} from '@repo/types';
import type { CartLineItem } from '../marketing/marketing.constants';
import { calculateOrderTotals, parseMoney, resolveVariantPricing, roundMoney } from '@repo/utils';
import { CartRepository } from './cart.repository';
import { PricingService } from '../pricing/pricing.service';
import { SettingsService } from '../settings/settings.service';
import { ProductAnalyticsService } from '../plm/intelligence/product-analytics.service';
import { MarketingEventBusService } from '../marketing/events/marketing-event-bus.service';
import { CxEventPublisher } from '../cx/events/cx-event.publisher';
import { MediaResolverService } from '../pim/media-resolver.service';
import { cardThumbnail } from '../pim/media-resolver';
import type { CardThumbnail } from '@repo/types';
import {
  COD_HANDLING_FEE,
  resolveCodFee,
  resolveFreeShippingThreshold,
  resolveStandardShipping,
} from './shipping-rule';
import { withTransaction, type DbTransaction } from '@repo/database';

const GIFT_WRAP_FEE = 49;
const MAX_QTY = 99;

/**
 * The shape mergeCart actually reads off a guest cart line. Both item queries
 * (`getItemsTx`, `getSavedItemsTx`) inner-join variant → product, so these three
 * are always present together; only the columns the merge rules consult are
 * named here.
 */
type MergeSourceRow = {
  item: { variantId: string; quantity: number };
  variant: { isActive: boolean } | null;
  product: { isActive: boolean; status: string; publishedAt: Date | null } | null;
};
const CART_ABANDON_DELAY_MS = 3600000; // 1 hour

/** Human-readable reason a stored coupon stopped applying; never a driver/stack message. */
function couponFailureMessage(err: unknown, code: string): string {
  if (err instanceof HttpException) {
    const res = err.getResponse();
    const message = typeof res === 'string' ? res : (res as { message?: unknown })?.message;
    if (typeof message === 'string' && message) {
      return message === 'Coupon not found' ? `Coupon ${code} is no longer valid` : `Coupon ${code}: ${message}`;
    }
  }
  return `Coupon ${code} could not be applied`;
}

@Injectable()
export class CartService {
  constructor(
    private readonly repo: CartRepository,
    private readonly pricing: PricingService,
    private readonly settings: SettingsService,
    private readonly analytics: ProductAnalyticsService,
    private readonly marketingBus: MarketingEventBusService,
    private readonly mediaResolver: MediaResolverService,
    @Optional() @Inject(forwardRef(() => CxEventPublisher))
    private readonly cxEvents?: CxEventPublisher,
  ) {}

  /** Dedicated context so the merge lifecycle is greppable as `[cart.merge]`. */
  private readonly mergeLogger = new Logger('cart.merge');

  private async resolveCart(userId?: string, guestId?: string) {
    if (userId) {
      const [c] = await this.repo.findByUser(userId);
      if (c) return c;
      const [n] = await this.repo.create({ userId });
      return n!;
    }
    if (guestId) {
      const [c] = await this.repo.findByGuest(guestId);
      if (c) return c;
      const [n] = await this.repo.create({ guestId });
      return n!;
    }
    throw new NotFoundException('Cart not found');
  }

  private stockInfo(inv: { quantity: number; reservedQuantity: number; lowStockThreshold: number | null } | undefined) {
    const available = inv ? Math.max(0, inv.quantity - inv.reservedQuantity) : 0;
    const threshold = inv?.lowStockThreshold ?? 5;
    return { available, lowStock: available > 0 && available <= threshold, inStock: available > 0 };
  }

  private buildCheckoutView(
    row: {
      variant: Awaited<ReturnType<CartRepository['getItems']>>[number]['variant'];
      product: Awaited<ReturnType<CartRepository['getItems']>>[number]['product'];
    },
    inventoryByVariantId: Map<string, { quantity: number; reservedQuantity: number; lowStockThreshold: number | null }>,
    imageByProductId: Map<string, { url: string; thumbnail: CardThumbnail | null }>,
  ): CheckoutView {
    const stock = this.stockInfo(inventoryByVariantId.get(row.variant.id));
    const img = imageByProductId.get(row.product.id) ?? null;
    const compareAtPrice = row.variant.compareAtPrice ?? row.product.compareAtPrice;
    // Same resolver the product page uses, so the "You save" figure in the cart
    // matches the one the shopper saw before adding the item — including the
    // product-level fallback for a variant with no MRP of its own.
    const { mrp } = resolveVariantPricing(
      { price: row.variant.price, mrp: row.variant.mrp, compareAtPrice: row.variant.compareAtPrice },
      { basePrice: row.product.basePrice, mrp: row.product.compareAtPrice, compareAtPrice: row.product.compareAtPrice },
    );
    return {
      id: row.product.id,
      slug: row.product.slug,
      name: row.product.name,
      categoryId: row.product.categoryId,
      brandId: row.product.brandId,
      variantId: row.variant.id,
      sku: row.variant.sku,
      // Some older published products predate DAM/legacy product_images but
      // still carry an SEO image. It is a genuine catalog asset, not a UI
      // placeholder, and keeps checkout review lines visually identifiable.
      thumbnailUrl: img?.url ?? row.product.ogImageUrl ?? null,
      pricing: {
        sellingPrice: row.variant.price,
        mrp,
        compareAtPrice,
        currency: 'INR',
        gstRate: row.product.gstRate ?? '18.00',
        hsnCode: row.product.hsnCode ?? null,
      },
      inventory: {
        inStock: stock.inStock,
        quantity: stock.available,
        minOrderQty: 1,
        maxOrderQty: null,
      },
      weightGrams: row.variant.weightGrams ?? null,
      attributes: (row.variant.attributes ?? {}) as Record<string, string>,
    };
  }

  private async mapCartItem(
    row: Awaited<ReturnType<CartRepository['getItems']>>[number],
    inventoryByVariantId: Map<string, { quantity: number; reservedQuantity: number; lowStockThreshold: number | null }>,
    imageByProductId: Map<string, { url: string; thumbnail: CardThumbnail | null }>,
  ): Promise<CartItem> {
    const product = this.buildCheckoutView(row, inventoryByVariantId, imageByProductId);
    const price = parseMoney(product.pricing.sellingPrice);
    const stock = this.stockInfo(inventoryByVariantId.get(row.variant.id));
    const maxQuantity = Math.min(MAX_QTY, stock.available || MAX_QTY);
    return {
      id: row.item.id,
      quantity: row.item.quantity,
      lineTotal: roundMoney(price * row.item.quantity).toFixed(2),
      maxQuantity,
      lowStock: stock.lowStock,
      brandName: row.brand?.name ?? null,
      product,
    };
  }

  private async mapSavedItem(
    row: Awaited<ReturnType<CartRepository['getSavedItems']>>[number],
    inventoryByVariantId: Map<string, { quantity: number; reservedQuantity: number; lowStockThreshold: number | null }>,
    imageByProductId: Map<string, { url: string; thumbnail: CardThumbnail | null }>,
  ): Promise<SavedCartItem> {
    return {
      id: row.item.id,
      quantity: row.item.quantity,
      product: this.buildCheckoutView(row, inventoryByVariantId, imageByProductId),
    };
  }

  async buildTotals(
    items: CartItem[],
    cart: { couponCode?: string | null; giftWrap?: boolean },
    userId?: string,
    pincode?: string,
    paymentMethod?: string,
  ): Promise<CartTotals> {
    // Merchandise value is the server-computed selling price × quantity. It
    // deliberately excludes shipping, tax and coupons: a discount must never
    // make a shopper who qualified at ₹300 lose free shipping.
    // Read this policy setting directly instead of through the public-settings
    // cache. A policy migration must take effect immediately even when Redis
    // still holds a pre-deploy public settings snapshot.
    const freeShippingThreshold = resolveFreeShippingThreshold(
      await this.settings.getSettingValue('free_shipping_threshold'),
    );

    let mrp = 0;
    let subtotal = 0;
    for (const item of items) {
      const linePrice = parseMoney(item.product.pricing.sellingPrice) * item.quantity;
      subtotal += linePrice;
      const itemMrpRaw = item.product.pricing.mrp;
      const itemMrp = itemMrpRaw ? parseMoney(itemMrpRaw) : 0;
      mrp += itemMrp > 0 ? itemMrp * item.quantity : linePrice;
    }
    mrp = roundMoney(mrp);
    subtotal = roundMoney(subtotal);
    const productDiscount = roundMoney(Math.max(0, mrp - subtotal));

    let couponDiscount = 0;
    let couponError: string | null = null;
    let appliedCode: string | null = cart.couponCode ?? null;
    if (appliedCode && !userId) {
      // Coupons are a signed-in feature (per-user limits need an identity).
      // A guest cart that still carries a code gets full price and a reason.
      appliedCode = null;
      couponError = 'Sign in to use coupon codes';
    }
    if (appliedCode && userId) {
      try {
        const applied = await this.pricing.applyCoupon(appliedCode, subtotal, userId, this.toCouponLineItems(items));
        couponDiscount = parseMoney(applied.discount);
      } catch (err) {
        // The server is the only authority on the discount: a coupon that no
        // longer validates contributes 0, and the customer is told why rather
        // than discovering full price at payment.
        appliedCode = null;
        couponError = couponFailureMessage(err, cart.couponCode ?? '');
      }
    }

    const giftWrapFee = cart.giftWrap ? GIFT_WRAP_FEE : 0;
    const orderItems = items.map((i) => ({
      price: parseMoney(i.product.pricing.sellingPrice),
      quantity: i.quantity,
      gstRate: parseMoney(i.product.pricing.gstRate),
    }));
    const totals = calculateOrderTotals(orderItems, couponDiscount, 0, false);
    // This is the one customer shipping rule used for cart preview, checkout
    // validation and order creation because all three call buildTotals.
    const shipping = resolveStandardShipping(subtotal, freeShippingThreshold);
    // Added on top of everything and never discounted: it is a payment-handling
    // charge, not merchandise, so coupons and the free-delivery rule ignore it.
    const codFee = resolveCodFee(paymentMethod);
    const grandTotal = roundMoney(totals.total + shipping + giftWrapFee + codFee);
    const savings = roundMoney(productDiscount + couponDiscount);
    const amountToFreeShipping = roundMoney(Math.max(0, freeShippingThreshold - subtotal));

    return {
      mrp: mrp.toFixed(2),
      subtotal: subtotal.toFixed(2),
      productDiscount: productDiscount.toFixed(2),
      couponDiscount: couponDiscount.toFixed(2),
      shipping: shipping.toFixed(2),
      tax: totals.totalTax.toFixed(2),
      giftWrap: giftWrapFee.toFixed(2),
      codFee: codFee.toFixed(2),
      codHandlingFee: COD_HANDLING_FEE,
      grandTotal: grandTotal.toFixed(2),
      savings: savings.toFixed(2),
      freeShippingThreshold,
      amountToFreeShipping: amountToFreeShipping != null ? amountToFreeShipping : null,
      couponError,
    };
  }

  private toCouponLineItems(items: CartItem[]): CartLineItem[] {
    return items.map((item) => ({
      productId: item.product.id,
      categoryId: item.product.categoryId,
      brandId: item.product.brandId,
      price: item.product.pricing.sellingPrice,
      quantity: item.quantity,
    }));
  }

  private async assembleCart(
    userId: string | undefined,
    guestId: string | undefined,
    pincode?: string,
    paymentMethod?: string,
  ): Promise<Cart> {
    const cartRow = await this.resolveCart(userId, guestId);
    const rows = await this.repo.getItems(cartRow.id);
    const savedRows = await this.repo.getSavedItems(cartRow.id);
    const variantIds = Array.from(new Set([...rows.map((r) => r.variant.id), ...savedRows.map((r) => r.variant.id)]));
    const productIds = Array.from(new Set([...rows.map((r) => r.product.id), ...savedRows.map((r) => r.product.id)]));

    const [inventories, mediaByProduct] = await Promise.all([
      this.repo.getInventories(variantIds),
      this.mediaResolver.resolveMedia(productIds),
    ]);

    const inventoryByVariantId = new Map(
      inventories.map((i) => [i.variantId, { quantity: i.quantity, reservedQuantity: i.reservedQuantity, lowStockThreshold: i.lowStockThreshold ?? null }]),
    );

    const imageByProductId = new Map<string, { url: string; thumbnail: CardThumbnail | null }>();
    for (const [productId, media] of mediaByProduct) {
      if (media.thumbnail) imageByProductId.set(productId, { url: media.thumbnail, thumbnail: cardThumbnail(media.thumbnailVariants, media.thumbnailBlurHash) });
    }

    const items = await Promise.all(rows.map((r) => this.mapCartItem(r, inventoryByVariantId, imageByProductId)));
    const savedItems = await Promise.all(savedRows.map((r) => this.mapSavedItem(r, inventoryByVariantId, imageByProductId)));
    const subtotal = roundMoney(items.reduce((s, i) => s + parseMoney(i.lineTotal), 0)).toFixed(2);
    const itemCount = items.reduce((s, i) => s + i.quantity, 0);
    const totals = await this.buildTotals(items, cartRow, userId, pincode, paymentMethod);

    let appliedCoupon = null;
    if (cartRow.couponCode && userId && parseMoney(totals.couponDiscount) > 0) {
      appliedCoupon = { code: cartRow.couponCode, discount: totals.couponDiscount, type: 'coupon' };
    }

    return {
      id: cartRow.id,
      items,
      savedItems,
      subtotal,
      itemCount,
      appliedCoupon,
      giftMessage: cartRow.giftMessage,
      specialInstructions: cartRow.specialInstructions,
      giftWrap: cartRow.giftWrap ?? false,
      totals,
    };
  }

  async getCart(userId?: string, guestId?: string) {
    return this.assembleCart(userId, guestId);
  }

  async previewCart(userId: string | undefined, guestId: string | undefined, input: CartPreviewInput) {
    if (input.couponCode) {
      const cartRow = await this.resolveCart(userId, guestId);
      await this.repo.updateCart(cartRow.id, { couponCode: input.couponCode.toUpperCase() });
    }
    return this.assembleCart(userId, guestId, input.pincode, input.paymentMethod);
  }

  async previewBuyNowCart(
    variantId: string,
    quantity: number,
    userId: string | undefined,
    guestId: string | undefined,
    input: CartPreviewInput
  ): Promise<Cart> {
    const [row] = await this.repo.getVariantWithProduct(variantId);
    if (!row) throw new NotFoundException('Variant not found');
    
    // 'active' was never a real value of products.status (the workflow is
    // draft → published → archived, same as catalog.repository's own sellability
    // gate: is_active = true AND status = 'published') — this check rejected every
    // real published product, so Buy Now could never reach payment for any live item.
    if (!row.product.isActive || row.product.status !== 'published') {
      throw new BadRequestException('Product is not available for purchase');
    }
    if (!row.variant.isActive) throw new BadRequestException('This variant is not available for purchase');

    const [inv] = await this.repo.getInventory(variantId);
    const inventoryMap = new Map([
      [variantId, { quantity: inv?.quantity ?? 0, reservedQuantity: inv?.reservedQuantity ?? 0, lowStockThreshold: inv?.lowStockThreshold ?? null }]
    ]);

    const mediaMap = await this.mediaResolver.resolveMedia([row.product.id]);
    const imageMap = new Map<string, { url: string; thumbnail: CardThumbnail | null }>();
    const media = mediaMap.get(row.product.id);
    if (media?.thumbnail) imageMap.set(row.product.id, { url: media.thumbnail, thumbnail: cardThumbnail(media.thumbnailVariants, media.thumbnailBlurHash) });

    const ephemeralItem = await this.mapCartItem(
      { item: { quantity, id: 'buy-now', cartId: 'buy-now', variantId, createdAt: new Date(), updatedAt: new Date() }, ...row },
      inventoryMap,
      imageMap
    );

    const items = [ephemeralItem];
    const subtotal = roundMoney(parseMoney(ephemeralItem.lineTotal)).toFixed(2);
    
    const cartState = { couponCode: input.couponCode?.toUpperCase(), giftWrap: input.giftWrap ?? false };
    const totals = await this.buildTotals(items, cartState, userId, input.pincode, input.paymentMethod);

    let appliedCoupon = null;
    if (cartState.couponCode && userId && parseMoney(totals.couponDiscount) > 0) {
      appliedCoupon = { code: cartState.couponCode, discount: totals.couponDiscount, type: 'coupon' };
    }

    return {
      id: 'buy-now-cart',
      items,
      savedItems: [],
      subtotal,
      itemCount: quantity,
      appliedCoupon,
      giftMessage: null,
      specialInstructions: null,
      giftWrap: input.giftWrap ?? false,
      totals,
    };
  }

  async addItem(variantId: string, quantity: number, userId?: string, guestId?: string) {
    const [inv] = await this.repo.getInventory(variantId);
    const stock = this.stockInfo(inv ? { quantity: inv.quantity, reservedQuantity: inv.reservedQuantity, lowStockThreshold: inv.lowStockThreshold ?? null } : undefined);
    if (!stock.inStock) throw new ConflictException('Item is out of stock');
    const cart = await this.resolveCart(userId, guestId);
    const [existing] = await this.repo.findItem(cart.id, variantId);
    const newQty = (existing?.quantity ?? 0) + quantity;
    if (newQty > stock.available) {
      throw new ConflictException({ message: 'Insufficient stock', available: stock.available });
    }
    if (existing) await this.repo.updateItem(existing.id, newQty, cart.id);
    else await this.repo.addItem({ cartId: cart.id, variantId, quantity });
    void this.analytics.recordAddToCart(variantId);
    this.marketingBus.scheduleCartAbandonmentCheck(cart.id, userId, CART_ABANDON_DELAY_MS);
    if (userId) {
      this.marketingBus.emit({
        eventType: 'cart.updated',
        userId,
        payload: { cartId: cart.id, action: 'add_item', variantId, quantity },
      });
    }
    this.cxEvents?.emit({
      eventType: 'cart.item_added',
      userId,
      guestId,
      payload: { cartId: cart.id, variantId, quantity },
    });
    return this.getCart(userId, guestId);
  }

  async updateItem(itemId: string, quantity: number, userId?: string, guestId?: string) {
    const cart = await this.resolveCart(userId, guestId);
    const [row] = await this.repo.findItemById(itemId, cart.id);
    if (!row) throw new NotFoundException('Cart item not found');
    const [inv] = await this.repo.getInventory(row.variantId);
    const stock = this.stockInfo(inv ? { quantity: inv.quantity, reservedQuantity: inv.reservedQuantity, lowStockThreshold: inv.lowStockThreshold ?? null } : undefined);
    if (quantity > stock.available) {
      throw new ConflictException({ message: 'Insufficient stock', available: stock.available });
    }
    await this.repo.updateItem(itemId, quantity, cart.id);
    return this.getCart(userId, guestId);
  }

  async removeItem(itemId: string, userId?: string, guestId?: string) {
    const cart = await this.resolveCart(userId, guestId);
    await this.repo.removeItem(itemId, cart.id);
    this.cxEvents?.emit({
      eventType: 'cart.item_removed',
      userId,
      guestId,
      payload: { itemId },
    });
    return this.getCart(userId, guestId);
  }

  async applyCoupon(code: string, userId?: string, guestId?: string) {
    if (!userId && !guestId) {
      throw new BadRequestException('Sign in to apply coupons');
    }
    const cartRow = await this.resolveCart(userId, guestId);
    const cart = await this.assembleCart(userId, guestId);
    await this.pricing.validateCoupon(code, parseMoney(cart.subtotal), userId, this.toCouponLineItems(cart.items));
    await this.repo.updateCart(cartRow.id, { couponCode: code.toUpperCase() });
    return this.getCart(userId, guestId);
  }

  async removeCoupon(userId?: string, guestId?: string) {
    const cartRow = await this.resolveCart(userId, guestId);
    await this.repo.updateCart(cartRow.id, { couponCode: null });
    return this.getCart(userId, guestId);
  }

  async updateMeta(
    data: { giftMessage?: string; specialInstructions?: string; giftWrap?: boolean },
    userId?: string,
    guestId?: string,
  ) {
    const cartRow = await this.resolveCart(userId, guestId);
    await this.repo.updateCart(cartRow.id, data);
    return this.getCart(userId, guestId);
  }

  async saveForLater(itemId: string, userId?: string, guestId?: string) {
    const cart = await this.resolveCart(userId, guestId);
    const [row] = await this.repo.findItemById(itemId, cart.id);
    if (!row) throw new NotFoundException('Cart item not found');
    const [existing] = await this.repo.findSavedItem(cart.id, row.variantId);
    if (existing) {
      await this.repo.updateSavedItem(existing.id, existing.quantity + row.quantity, cart.id);
    } else {
      await this.repo.addSavedItem({ cartId: cart.id, variantId: row.variantId, quantity: row.quantity });
    }
    await this.repo.removeItem(itemId, cart.id);
    return this.getCart(userId, guestId);
  }

  async restoreSavedItem(savedId: string, userId?: string, guestId?: string) {
    const cart = await this.resolveCart(userId, guestId);
    const [saved] = await this.repo.findSavedItemById(savedId, cart.id);
    if (!saved) throw new NotFoundException('Saved item not found');
    const [inv] = await this.repo.getInventory(saved.variantId);
    const stock = this.stockInfo(inv ? { quantity: inv.quantity, reservedQuantity: inv.reservedQuantity, lowStockThreshold: inv.lowStockThreshold ?? null } : undefined);
    if (!stock.inStock) throw new ConflictException('Item is out of stock');
    const [existing] = await this.repo.findItem(cart.id, saved.variantId);
    const qty = Math.min(saved.quantity, stock.available);
    if (existing) await this.repo.updateItem(existing.id, existing.quantity + qty, cart.id);
    else await this.repo.addItem({ cartId: cart.id, variantId: saved.variantId, quantity: qty });
    await this.repo.removeSavedItem(savedId, cart.id);
    return this.getCart(userId, guestId);
  }

  async removeSavedItem(savedId: string, userId?: string, guestId?: string) {
    const cart = await this.resolveCart(userId, guestId);
    await this.repo.removeSavedItem(savedId, cart.id);
    return this.getCart(userId, guestId);
  }

  async clearCart(userId?: string, guestId?: string) {
    const cart = await this.resolveCart(userId, guestId);
    await this.repo.clearItems(cart.id);
    await this.repo.updateCart(cart.id, {
      couponCode: null,
      giftMessage: null,
      specialInstructions: null,
      giftWrap: false,
    });
    return this.getCart(userId, guestId);
  }

  /**
   * Guest → authenticated cart merge.
   *
   * Contract: this is a *cart* operation with its own failure boundary. The
   * caller is already authenticated by the time it runs — a merge that fails
   * must never invalidate the session, and the client treats a rejection here
   * as "cart unchanged", not "login failed".
   *
   * Atomicity. Everything that writes runs inside one transaction through the
   * `tx` handle. The previous version called `this.resolveCart()` and
   * `this.getCart()` from inside the callback, and both of those go through
   * `this.repo`, i.e. the *pooled* connection — not `tx`. Two consequences,
   * both real: a user cart created by `resolveCart` survived a rollback, and
   * the cart returned to the client was read on a connection that could not
   * see the still-uncommitted merge, so a successful merge answered with the
   * pre-merge cart. The read is now done after the transaction commits.
   *
   * Idempotency. `lockByGuestTx` takes a row lock on the guest cart. A second
   * concurrent merge (double submit, two tabs, a retry after the proxy's 8s
   * timeout) blocks there until the first commits, then finds the guest cart
   * deleted and returns the canonical cart untouched. Quantities cannot double.
   *
   * Merge rule for a variant present on both sides: quantities are ADDED, then
   * clamped to whichever is smaller of MAX_QTY and sellable inventory. Adding
   * is what a shopper means by "keep what I picked"; clamping is what stock and
   * the per-line cap allow. A line that clamps is reported as adjusted, a line
   * that cannot be carried over at all is reported as removed — neither aborts
   * the merge.
   */
  async mergeCart(userId: string, guestId: string): Promise<CartMergeResult> {
    const startedAt = Date.now();
    this.logMergeEvent('CART_MERGE_STARTED', { userId });

    let summary: CartMergeSummary;
    try {
      summary = await withTransaction(this.repo.txDb, (tx) => this.mergeCartTx(tx, userId, guestId));
    } catch (err) {
      this.logMergeEvent('CART_MERGE_FAILED', {
        userId,
        durationMs: Date.now() - startedAt,
        reason: err instanceof Error ? err.message : 'unknown',
      });
      throw err;
    }

    // Read the canonical cart only after the transaction has committed, so the
    // response reflects what was actually persisted.
    const cart = await this.getCart(userId);

    this.logMergeEvent(
      summary.removedItems.length > 0 || summary.adjustedItems.length > 0
        ? 'CART_MERGE_PARTIAL'
        : 'CART_MERGE_SUCCESS',
      {
        userId,
        durationMs: Date.now() - startedAt,
        merged: summary.mergedItemCount,
        removed: summary.removedItems.length,
        adjusted: summary.adjustedItems.length,
        savedMerged: summary.mergedSavedCount,
        noop: !summary.merged,
      },
    );

    return { ...cart, merge: summary };
  }

  /** The transactional body of {@link mergeCart}. Every write here uses `tx`. */
  private async mergeCartTx(tx: DbTransaction, userId: string, guestId: string): Promise<CartMergeSummary> {
    const noop: CartMergeSummary = {
      merged: false,
      mergedItemCount: 0,
      mergedSavedCount: 0,
      removedItems: [],
      adjustedItems: [],
      couponPromoted: false,
    };

    // Serialises concurrent merges for this guest id; see the doc comment above.
    const [guestCart] = await this.repo.lockByGuestTx(tx, guestId);
    if (!guestCart) return noop;

    // Resolve (or create) the user cart on the transaction, so a rollback
    // cannot leave a stray empty cart behind.
    const userCart = await this.resolveCartTx(tx, userId);
    if (guestCart.id === userCart.id) return noop;

    const guestItems = (await this.repo.getItemsTx(tx, guestCart.id)) as MergeSourceRow[];
    const guestSaved = (await this.repo.getSavedItemsTx(tx, guestCart.id)) as MergeSourceRow[];

    const variantIds = Array.from(new Set([...guestItems, ...guestSaved].map((r) => r.item.variantId)));
    const inventories = (await this.repo.getInventoriesTx(tx, variantIds)) as Array<{
      variantId: string;
      quantity: number;
      reservedQuantity: number;
    }>;
    const inventoryByVariantId = new Map(inventories.map((i) => [i.variantId, i]));

    const removedItems: CartMergeRemovedItem[] = [];
    const adjustedItems: CartMergeAdjustedItem[] = [];
    let mergedItemCount = 0;

    for (const row of guestItems) {
      const variantId = row.item.variantId;
      const requested = row.item.quantity;

      // A variant whose product was unpublished, deactivated or archived while
      // the guest was shopping must not silently reappear in a real cart. (A
      // hard-deleted product or variant never reaches this loop at all: both
      // item queries inner-join through variant to product.)
      const unavailable = this.unavailableReason(row);
      if (unavailable) {
        removedItems.push({ variantId, requestedQuantity: requested, reason: unavailable });
        continue;
      }

      const inv = inventoryByVariantId.get(variantId);
      const available = inv ? Math.max(0, inv.quantity - inv.reservedQuantity) : 0;
      if (available <= 0) {
        removedItems.push({ variantId, requestedQuantity: requested, reason: 'out_of_stock' });
        continue;
      }

      const cap = Math.min(MAX_QTY, available);
      const delta = Math.min(requested, cap);

      // One statement, so a concurrent writer on the same line cannot cause a
      // lost update. The CASE in the repository clamps the summed quantity.
      const upserted = (await this.repo.upsertItemTx(tx, userCart.id, variantId, delta, delta, cap)) as Array<{
        quantity: number;
      }>;
      const finalQuantity = upserted[0]?.quantity ?? 0;

      mergedItemCount++;
      if (finalQuantity < requested) {
        adjustedItems.push({
          variantId,
          requestedQuantity: requested,
          finalQuantity,
          reason: finalQuantity >= MAX_QTY ? 'max_quantity' : 'limited_stock',
        });
      }
    }

    let mergedSavedCount = 0;
    for (const row of guestSaved) {
      const variantId = row.item.variantId;
      // Saved-for-later is a wishlist, not a purchase: it deliberately tolerates
      // out-of-stock, and only skips items that are no longer sellable products
      // at all.
      if (this.unavailableReason(row)) continue;
      const [existing] = await this.repo.findSavedItemTx(tx, userCart.id, variantId);
      if (existing) continue;
      await this.repo.addSavedItemTx(tx, {
        cartId: userCart.id,
        variantId,
        quantity: Math.min(row.item.quantity, MAX_QTY),
      });
      mergedSavedCount++;
    }

    // The signed-in cart's own coupon wins; a guest coupon only fills a gap.
    let couponPromoted = false;
    if (guestCart.couponCode && !userCart.couponCode) {
      await this.repo.updateCartTx(tx, userCart.id, { couponCode: guestCart.couponCode });
      couponPromoted = true;
    }

    // Retiring the guest cart is what makes a replay a no-op. cart_items and
    // cart_saved_items cascade on delete (see schema/commerce.ts).
    await this.repo.deleteCartTx(tx, guestCart.id);

    return {
      merged: true,
      mergedItemCount,
      mergedSavedCount,
      removedItems,
      adjustedItems,
      couponPromoted,
    };
  }

  /** Transaction-bound twin of resolveCart, for the user side of a merge. */
  private async resolveCartTx(tx: DbTransaction, userId: string) {
    const [existing] = await this.repo.findByUserTx(tx, userId);
    if (existing) return existing;
    const [created] = await this.repo.createTx(tx, { userId });
    return created!;
  }

  /**
   * Why a guest line cannot be carried into a real cart, or null when it can.
   * Mirrors the storefront's own sellability rules.
   */
  private unavailableReason(row: MergeSourceRow): CartMergeRemovedItem['reason'] | null {
    if (!row.variant?.isActive) return 'variant_unavailable';
    if (!row.product?.isActive) return 'product_inactive';
    if (row.product.status !== 'published' || !row.product.publishedAt) return 'product_unpublished';
    return null;
  }

  /**
   * Structured, greppable lifecycle log. Deliberately carries ids and counts
   * only — never cart contents, tokens, phone numbers or OTP values.
   */
  private logMergeEvent(event: string, fields: Record<string, unknown>) {
    try {
      this.mergeLogger.log(JSON.stringify({ event, ...fields }));
    } catch {
      /* logging must never break a request */
    }
  }
}
