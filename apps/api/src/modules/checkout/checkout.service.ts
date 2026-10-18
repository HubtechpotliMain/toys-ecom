import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { CheckoutValidation, CreateOrderInput } from '@repo/types';
import { generateOrderNumber, lookupPincode, lookupPincodeRemote, parseMoney } from '@repo/utils';
import { createDatabase, withTransaction } from '@repo/database';
import { DRIZZLE, QUEUE_NAMES } from '../../common/constants';
import { QueueService } from '../../queue/queue.module';
import { CartService } from '../cart/cart.service';
import { resolveCodFee } from '../cart/shipping-rule';
import { InventoryLockService } from '../inventory/inventory-lock.service';
import { OrdersRepository } from '../orders/orders.repository';
import { OrderEngineService } from '../orders/order-engine/order-engine.service';
import { PricingRepository } from '../pricing/pricing.repository';
import { ShippingService } from '../shipping/shipping.service';
import { resolveEta } from '../shipping/delivery-eta';
import { WarehouseAllocationService } from '../fulfillment/allocation/warehouse-allocation.service';
import { SettingsService } from '../settings/settings.service';
import { InvoiceService } from '../invoices/invoice.service';
import { OrderNotificationService } from '../notifications/order-notification.service';
import { LoyaltyService } from '../loyalty/loyalty.service';
import { ProductAnalyticsService } from '../plm/intelligence/product-analytics.service';
import { MarketingEventPublisher } from '../marketing/events/marketing-event.publisher';
import { AnalyticsEventPublisher } from '../analytics/events/analytics-event.publisher';
import { CxEventPublisher } from '../cx/events/cx-event.publisher';
import { VelocityEngineService } from '../security/engines/velocity-engine.service';
import {
  CHECKOUT_RETRY_MESSAGE,
  isAlreadyPlacedOrder,
  resolveCheckoutIdempotency,
  shouldReuseExistingOrder,
} from './checkout-attempt';
import { isUniqueViolation } from '../cms/cms-slug.util';

/**
 * Delivery-date arithmetic and validation live in ./shipping/delivery-eta,
 * which is pure and unit-tested. The two helpers that used to sit here both
 * had defects that reached production:
 *
 *  - the day-adding helper did `istDayOfMonth + days` without coercing `days`,
 *    and Shiprocket sends `estimated_delivery_days` as a STRING, so `29 + "3"`
 *    became the string "293" and `Date.UTC(2026, 8, 293)` resolved to
 *    2027-06-20 — the "Sun, 20 Jun" shown at checkout on 29 Sep 2026;
 *  - the ETD validator checked only an upper bound, so a past provider date
 *    passed straight through, and on rejection it substituted a fabricated
 *    "today + 5 days" instead of reporting that the provider data was bad.
 */

@Injectable()
export class CheckoutService {
  private readonly logger = new Logger(CheckoutService.name);

  constructor(
    private readonly cart: CartService,
    private readonly orders: OrdersRepository,
    private readonly orderEngine: OrderEngineService,
    private readonly inventoryLock: InventoryLockService,
    private readonly pricing: PricingRepository,
    private readonly shipping: ShippingService,
    private readonly allocation: WarehouseAllocationService,
    private readonly settings: SettingsService,
    private readonly invoices: InvoiceService,
    private readonly notifications: OrderNotificationService,
    private readonly loyalty: LoyaltyService,
    private readonly analytics: ProductAnalyticsService,
    private readonly marketingEvents: MarketingEventPublisher,
    private readonly analyticsEvents: AnalyticsEventPublisher,
    private readonly cxEvents: CxEventPublisher,
    private readonly velocity: VelocityEngineService,
    private readonly queue: QueueService,
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
  ) {
    // Drains the work that schedulePostConfirmSideEffects hands off. Runs on
    // whichever instances have QUEUE_ROLE worker or all.
    this.queue.registerWorker<{ orderId: string; userId: string | null; totalAmount: string }>(
      QUEUE_NAMES.ORDER_POST_CONFIRM,
      async (job) =>
        this.runPostConfirmSideEffects(
          { userId: job.data.userId, totalAmount: job.data.totalAmount },
          job.data.orderId,
        ),
      2,
    );
  }

  private emitOrderEvents(order: {
    id: string;
    userId?: string | null;
    guestId?: string | null;
    orderNumber: string;
    totalAmount: string;
    discountAmount: string;
    couponId?: string | null;
  }, opts?: { paid?: boolean }) {
    if (order.userId) {
      this.marketingEvents.emit({
        eventType: 'order.placed',
        userId: order.userId,
        payload: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          totalAmount: order.totalAmount,
          discountAmount: order.discountAmount,
        },
      });
      if (order.couponId) {
        this.marketingEvents.emit({
          eventType: 'coupon.applied',
          userId: order.userId,
          payload: { orderId: order.id, couponId: order.couponId, discountAmount: order.discountAmount },
        });
      }
    }

    this.analyticsEvents.emit({
      eventName: 'order.placed',
      userId: order.userId,
      sourceModule: 'orders',
      properties: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        totalAmount: order.totalAmount,
        discountAmount: order.discountAmount,
      },
    });

    if (opts?.paid) {
      this.analyticsEvents.emit({
        eventName: 'order.paid',
        userId: order.userId,
        sourceModule: 'orders',
        properties: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          totalAmount: order.totalAmount,
        },
      });
    }

    if (order.couponId) {
      this.analyticsEvents.emit({
        eventName: 'coupon.applied',
        userId: order.userId,
        sourceModule: 'orders',
        properties: {
          orderId: order.id,
          couponId: order.couponId,
          discountAmount: order.discountAmount,
        },
      });
    }

    this.cxEvents.emit({
      eventType: 'product.purchased',
      userId: order.userId ?? undefined,
      guestId: order.guestId ?? undefined,
      payload: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        totalAmount: order.totalAmount,
        paid: Boolean(opts?.paid),
      },
    });
  }

  async lookupPincode(pin: string) {
    const local = lookupPincode(pin);
    if (local) {
      return { pincode: local.pincode, city: local.city, state: local.state, district: local.district ?? null };
    }
    const remote = await lookupPincodeRemote(pin);
    if (!remote) throw new NotFoundException('Pincode not found');
    return { pincode: remote.pincode, city: remote.city, state: remote.state, district: remote.district ?? null };
  }

  async validate(
    userId: string | undefined,
    guestId: string | undefined,
    input: {
      shippingAddress: Record<string, unknown>;
      couponCode?: string;
      pincode?: string;
      giftWrap?: boolean;
      buyNowVariantId?: string;
      buyNowQuantity?: number;
      paymentMethod?: 'online' | 'cod';
    },
  ): Promise<CheckoutValidation> {
    const pincode = input.pincode ?? String((input.shippingAddress as { postalCode?: string }).postalCode ?? '');
    const paymentMethod = input.paymentMethod ?? 'online';

    const cart = input.buyNowVariantId
      ? await this.cart.previewBuyNowCart(
          input.buyNowVariantId,
          input.buyNowQuantity || 1,
          userId,
          guestId,
          { couponCode: input.couponCode, pincode, giftWrap: input.giftWrap, paymentMethod }
        )
      : await this.cart.previewCart(userId, guestId, {
          couponCode: input.couponCode,
          pincode,
          giftWrap: input.giftWrap,
          paymentMethod,
        });

    if (!cart.items.length) throw new BadRequestException('Cart is empty');

    for (const item of cart.items) {
      if (!item.product.inventory.inStock || item.quantity > item.product.inventory.quantity) {
        throw new BadRequestException(`Insufficient stock for ${item.product.name}`);
      }
    }

    const totals = cart.totals;
    if (!totals) throw new BadRequestException('Unable to calculate totals');
    if (input.couponCode && totals.couponError) {
      // Coupon eligibility must be an order boundary as well as a UI hint.
      // This prevents a stale or forged Buy Now coupon from creating a
      // full-price order that still records coupon usage.
      throw new BadRequestException(totals.couponError);
    }

    let estimatedDeliveryDays: number | null = null;
    let deliveryDate: string | null = null;
    let deliverySource: CheckoutValidation['deliverySource'] = null;
    if (pincode) {
      let providerEtd: unknown = null;
      let providerDays: unknown = null;
      try {
        const est = await this.shipping.estimateDelivery(pincode);
        if (est.serviceable) {
          providerEtd = est.etd;
          providerDays = est.estimatedDays;
        }
      } catch {
        // Provider failure falls through to the configured SLA below; the
        // shipping service has already logged the cause.
      }

      const configuredSla = Number(await this.settings.getSettingValue('delivery_sla_days'));
      const { eta, rejected } = resolveEta({
        etd: providerEtd,
        estimatedDays: providerDays,
        slaDays: Number.isFinite(configuredSla) && configuredSla >= 0 ? configuredSla : 5,
      });

      if (rejected.length) {
        // A rejected ETA is bad provider data, not a formatting problem. Log it
        // loudly rather than quietly reshaping it into something plausible.
        this.logger.warn(
          `Discarded unusable delivery estimate for pincode=${pincode}: ${rejected.join('; ')}`,
        );
      }

      if (eta) {
        estimatedDeliveryDays = eta.days;
        deliveryDate = eta.date;
        deliverySource = eta.source === 'configured_sla' ? 'configured_sla' : 'shiprocket';
      }
      // No usable candidate: both stay null and the storefront shows its
      // "delivery estimate pending" copy. We never invent a date.
    }

    return {
      cart,
      shippingAmount: totals.shipping,
      codFee: totals.codFee ?? '0.00',
      taxAmount: totals.tax,
      discountAmount: totals.couponDiscount,
      totalAmount: totals.grandTotal,
      estimatedDeliveryDays,
      deliveryDate,
      deliverySource,
      couponApplied: parseMoney(totals.couponDiscount) > 0,
      couponCode: cart.appliedCoupon?.code ?? input.couponCode ?? null,
      valid: true,
    };
  }

  /**
   * Coupon usage is written once per order, atomically with the counter, and
   * only after payment is confirmed — so an abandoned checkout never consumes
   * a use, and a retried confirmation never consumes two.
   */
  private async recordCouponUsage(order: { couponId: string | null; userId: string | null; discountAmount: string }, orderId: string) {
    if (!order.couponId || !order.userId) return;
    await this.pricing.recordUsageForOrder({
      couponId: order.couponId,
      userId: order.userId,
      orderId,
      discountAmount: order.discountAmount,
    });
  }

  async createPendingOrder(
    userId: string | undefined,
    guestId: string | undefined,
    input: CreateOrderInput,
    opts: { channel?: 'web' | 'ios' | 'android' } = {},
  ) {
    if (!userId && !input.guestPhone) {
      throw new BadRequestException('Guest phone number is required for guest checkout');
    }

    if (userId) {
      const risk = await this.velocity.checkoutVelocity(userId);
      if (!risk.allow) {
        throw new BadRequestException('Checkout blocked by fraud protection. Contact support.');
      }
      if (input.couponCode) {
        const couponRisk = await this.velocity.couponVelocity(userId, input.couponCode);
        if (!couponRisk.allow) {
          throw new BadRequestException('Coupon blocked by fraud protection.');
        }
      }
    }

    // An earlier pending/unpaid order is NOT a checkout lock — customers may hold any
    // number of orders. Duplicate submissions are stopped by the idempotency key
    // (one key = one checkout attempt = at most one order), not by customer state.
    const [existing] = await this.orders.findByIdempotency(input.idempotencyKey);
    if (existing?.userId && existing.userId !== userId) {
      // A key never grants access to (or the ability to detach) someone else's order.
      throw new BadRequestException('Invalid checkout attempt. Please refresh and try again.');
    }
    if (existing && isAlreadyPlacedOrder(existing.status)) {
      this.logger.log(
        JSON.stringify({
          msg: 'ORDER_CREATE_IDEMPOTENCY_HIT',
          orderId: existing.id,
          previousStatus: existing.status,
          userId: userId ?? null,
          paymentMethod: input.paymentMethod ?? null,
        }),
      );
      return this.getOrderDetail(existing.id, userId, guestId, input.guestPhone);
    }

    const pincode = input.pincode ?? input.shippingAddress.postalCode;
    const validation = await this.validate(userId, guestId, {
      shippingAddress: input.shippingAddress,
      couponCode: input.couponCode,
      pincode,
      giftWrap: input.giftWrap,
      buyNowVariantId: input.buyNowVariantId,
      buyNowQuantity: input.buyNowQuantity,
      paymentMethod: input.paymentMethod ?? 'online',
    });

    const cart = validation.cart;
    const totals = cart.totals!;
    let couponId: string | undefined;
    if (input.couponCode && userId) {
      const [coupon] = await this.pricing.findByCode(input.couponCode);
      couponId = coupon?.id;
    }

    const variants = await this.orders.getVariants(cart.items.map((i) => i.product.variantId));
    const variantMap = new Map(variants.map((v) => [v.variant.id, v]));
    for (const item of cart.items) {
      if (!variantMap.get(item.product.variantId)) throw new BadRequestException('Invalid cart item');
    }

    const cartLines = cart.items.map((i) => ({ variantId: i.product.variantId, quantity: i.quantity }));

    // Decides whether an existing order under this key is a retry of THIS cart. A
    // pending order for a different cart (abandoned payment, then the shopper added
    // another product) is a new checkout: it keeps its own row, loses the key.
    const isRetryOfSameCart = async (row: { id: string; status: string }) => {
      if (isAlreadyPlacedOrder(row.status)) return true;
      if (resolveCheckoutIdempotency(row.status) !== 'reuse') return false;
      const rows = await this.orders.getItems(row.id);
      return shouldReuseExistingOrder(
        row.status,
        rows.map((r) => ({ variantId: r.variantId, quantity: r.quantity })),
        cartLines,
      );
    };

    if (existing) {
      if (await isRetryOfSameCart(existing)) {
        this.logger.log(
          JSON.stringify({
            msg: 'ORDER_CREATE_IDEMPOTENCY_HIT',
            orderId: existing.id,
            previousStatus: existing.status,
            userId: userId ?? null,
            paymentMethod: input.paymentMethod ?? null,
          }),
        );
        // The shopper may have switched between prepaid and COD since the
        // first attempt; the reused order must carry this attempt's charges.
        await this.bindPaymentMethod(existing.id, input.paymentMethod ?? 'online');
        return this.getOrderDetail(existing.id, userId, guestId, input.guestPhone);
      }
      this.logger.log(
        JSON.stringify({
          msg: 'ORDER_CREATE_IDEMPOTENCY_REPLACE',
          orderId: existing.id,
          previousStatus: existing.status,
          userId: userId ?? null,
          paymentMethod: input.paymentMethod ?? null,
        }),
      );
    }

    this.logger.log(
      JSON.stringify({
        msg: 'ORDER_CREATE_STARTED',
        checkoutAttemptId: input.idempotencyKey,
        userId: userId ?? null,
        paymentMethod: input.paymentMethod ?? null,
        items: cartLines.length,
      }),
    );

    // Order row, inventory reservation, order items, and the reservation-expiry update must
    // succeed or fail together — otherwise a mid-sequence failure can strand reserved stock
    // with no order, or an order with no items/expiry set.
    let orderId: string;
    try {
      orderId = await withTransaction(this.drizzle.db, async (tx) => {
      // Re-check idempotency inside the transaction to narrow the race between the pre-check
      // above and this write. It cannot close it alone (READ COMMITTED) — the unique
      // constraint on idempotency_key is the real guarantee, handled in the catch below.
      const [existingInTx] = await this.orders.findByIdempotency(input.idempotencyKey, tx);
      if (existingInTx) {
        if (await isRetryOfSameCart(existingInTx)) return existingInTx.id;
        // Cancelled/refunded rows, or a pending order for a different cart, keep their
        // status. Drop the key so this attempt can insert a new pending order.
        await this.orders.update(existingInTx.id, { idempotencyKey: null }, tx);
      }

      const sequence = await this.orders.nextOrderSequence(tx);
      const orderNumber = generateOrderNumber(sequence);

      const [order] = await this.orders.create({
        orderNumber,
        userId: userId ?? null,
        guestId: guestId ?? null,
        guestPhone: input.guestPhone ?? null,
        status: 'pending',
        paymentStatus: 'pending',
        fulfillmentStatus: 'unfulfilled',
        paymentMethod: input.paymentMethod ?? 'online',
        channel: opts.channel ?? 'web',
        subtotal: totals.subtotal,
        discountAmount: totals.couponDiscount,
        shippingAmount: totals.shipping,
        codFee: totals.codFee ?? '0.00',
        taxAmount: totals.tax,
        cgst: (Math.floor(parseMoney(totals.tax) * 100 / 2) / 100).toFixed(2),
        sgst: (Math.ceil(parseMoney(totals.tax) * 100 / 2) / 100).toFixed(2),
        igst: '0',
        totalAmount: totals.grandTotal,
        shippingAddress: input.shippingAddress,
        billingAddress: input.billingAddress ?? input.shippingAddress,
        couponId,
        idempotencyKey: input.idempotencyKey,
        notes: input.notes ?? null,
      } as never, tx);

      const items = cart.items.map((i) => ({ variantId: i.product.variantId, quantity: i.quantity }));
      let orderExpiresAt: Date;
      try {
        orderExpiresAt = await this.inventoryLock.reserveForOrder(order!.id, items, undefined, tx);
      } catch (err) {
        this.logger.error(JSON.stringify({
          msg: 'CHECKOUT_RESERVATION_FAILED',
          checkoutAttemptId: input.idempotencyKey,
          userId, items, error: err instanceof Error ? err.message : String(err),
        }));
        throw new BadRequestException('One or more items could not be reserved. This can happen when stock changes during checkout. Please refresh and try again.');
      }

      const orderItemsData = cart.items.map((item) => {
        const v = variantMap.get(item.product.variantId)!;
        return {
          orderId: order!.id,
          variantId: item.product.variantId,
          productName: v.product.name,
          variantSku: v.variant.sku,
          variantAttributes: v.variant.attributes,
          quantity: item.quantity,
          unitPrice: item.product.pricing.sellingPrice,
          totalPrice: item.lineTotal,
          gstRate: item.product.pricing.gstRate,
          hsnCode: item.product.pricing.hsnCode,
          reservedQuantity: item.quantity,
        };
      });
      await this.orders.addItems(orderItemsData as never, tx);
      await this.orders.update(order!.id, { reservationExpiresAt: orderExpiresAt } as never, tx);
      await this.orderEngine.recordCreated(order!.id, 'Order created — inventory reserved', 'customer', tx);
      return order!.id;
      });
    } catch (err) {
      // Two simultaneous requests with the same key both passed the pre-checks; the loser
      // hits the unique constraint. That is a duplicate submission, not an error: its
      // transaction rolled back (no order, no reservation), so hand back the winner's order.
      if (isUniqueViolation(err)) {
        const [winner] = await this.orders.findByIdempotency(input.idempotencyKey);
        if (winner && winner.userId === (userId ?? null)) {
          this.logger.log(
            JSON.stringify({
              msg: 'ORDER_CREATE_IDEMPOTENCY_HIT',
              orderId: winner.id,
              reason: 'concurrent-duplicate',
              userId: userId ?? null,
            }),
          );
          await this.bindPaymentMethod(winner.id, input.paymentMethod ?? 'online');
          return this.getOrderDetail(winner.id, userId, guestId, input.guestPhone);
        }
      }
      this.logger.error(
        JSON.stringify({
          msg: 'ORDER_CREATE_FAILED',
          checkoutAttemptId: input.idempotencyKey,
          userId: userId ?? null,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
      throw err;
    }

    // Covers the in-transaction reuse of a pending order created under another
    // payment method; for a freshly inserted order it changes nothing.
    await this.bindPaymentMethod(orderId, input.paymentMethod ?? 'online');

    this.logger.log(
      JSON.stringify({
        msg: 'ORDER_CREATE_SUCCESS',
        orderId,
        checkoutAttemptId: input.idempotencyKey,
        userId: userId ?? null,
        paymentMethod: input.paymentMethod ?? null,
      }),
    );

    if (!input.buyNowVariantId && (input.giftMessage || input.giftWrap)) {
      await this.cart.updateMeta(
        { giftMessage: input.giftMessage, giftWrap: input.giftWrap },
        userId,
        guestId,
      );
    }

    return this.getOrderDetail(orderId, userId, guestId, input.guestPhone);
  }

  /**
   * Makes an unpaid order's payment method and COD handling fee agree with how
   * the shopper is about to pay. Called at every point where the method is
   * decided — order creation (including idempotent reuse), COD confirmation and
   * the online payment session — so a prepaid payment can never include the
   * COD fee and a COD order can never miss it. No-op for captured/closed orders.
   */
  async bindPaymentMethod(orderId: string, paymentMethod: 'online' | 'cod') {
    const [updated] = await this.orders.applyPaymentMethodCharges(orderId, paymentMethod, resolveCodFee(paymentMethod));
    return updated ?? null;
  }

  async confirmPaidOrder(orderId: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');

    // Atomic claim, not a plain read-then-write: the webhook and the client's
    // polling callback can both call confirmPaidOrder for the same order at
    // nearly the same instant. A plain `if (order.paymentStatus ===
    // 'captured') return` check here is a TOCTOU race — both could read
    // 'pending' before either writes, and both would then commit inventory,
    // send the confirmation email, and award loyalty points a second time.
    // claimPaymentCapture does a single conditional UPDATE, which Postgres
    // serializes per-row, so only one of the two racing calls ever gets a
    // non-empty result back.
    const claimed = await this.orders.claimPaymentCapture(orderId);
    if (!claimed.length) {
      const [current] = await this.orders.findById(orderId);
      if (current && current.paymentStatus !== 'captured') {
        // Money was taken for an order that is no longer payable (cancelled
        // while the shopper was inside the payment window, for instance).
        // Never fulfil it; leave the state untouched and shout for a refund.
        this.logger.error(
          `Payment captured for order ${orderId} in status "${current.status}" — order NOT confirmed. Refund required; manual review.`,
        );
      }
      return current ?? order;
    }

    // The claim above already moved the row to confirmed/captured, so this is
    // purely the lifecycle record. It is written directly rather than through
    // orderEngine.transition(): the transition table forbids failed -> confirmed
    // and this is the one place a failed order legitimately becomes confirmed
    // (a successful retry after a failed/abandoned attempt).
    await this.orders.addStatusHistory({
      orderId,
      eventType: 'payment',
      fromStatus: order.status,
      toStatus: 'confirmed',
      paymentStatusFrom: order.paymentStatus,
      paymentStatusTo: 'captured',
      fulfillmentStatusFrom: order.fulfillmentStatus,
      fulfillmentStatusTo: order.fulfillmentStatus,
      actorType: 'system',
      notes: order.status === 'failed' ? 'Payment captured on retry' : 'Payment captured',
      metadata: {},
    });

    await this.inventoryLock.commitForOrder(orderId);
    await this.orders.clearItemsReserved(orderId);
    try {
      await this.allocation.allocateForOrder(orderId);
    } catch {
      // Non-blocking: packing can allocate later
    }

    await this.recordCouponUsage(order, orderId);

    await this.cart.clearCart(order.userId ?? undefined, order.guestId ?? undefined);
    await this.schedulePostConfirmSideEffects(order, orderId);
    this.emitOrderEvents(order, { paid: true });
    void this.analytics.recordPurchaseForOrder(orderId);
    return this.orders.findById(orderId);
  }

  /**
   * Hands post-confirmation work to a background queue.
   *
   * Invoice rendering is CPU-bound PDFKit work followed by an R2 upload, the
   * confirmation email is a third-party HTTP call, and loyalty accrual is
   * another write — none of it is needed to tell the shopper their order was
   * placed, yet all of it used to run sequentially before the response. On the
   * payment-webhook path that is worse still: a slow email provider became a
   * webhook timeout, and Cashfree then retried the confirmation.
   *
   * If the queue is unavailable (Redis down) the work runs inline exactly as
   * before rather than being dropped — slow beats lost for a customer's
   * invoice.
   */
  private async schedulePostConfirmSideEffects(
    order: { userId: string | null; totalAmount: string },
    orderId: string,
  ) {
    const queued = await this.queue.addJob(QUEUE_NAMES.ORDER_POST_CONFIRM, 'post-confirm', {
      orderId,
      userId: order.userId,
      totalAmount: order.totalAmount,
    });
    if (!queued) {
      this.logger.warn(
        `ORDER_POST_CONFIRM enqueue failed for order ${orderId} — running side effects inline`,
      );
      await this.runPostConfirmSideEffects(order, orderId);
    }
  }

  // Invoice generation, notification delivery and loyalty accrual all call out
  // to third parties or do heavy work — none of them should be able to fail an
  // already-confirmed order. Previously any one of them throwing (a filesystem
  // hiccup on the host, a flaky provider) surfaced to the shopper as a bare
  // "An unexpected error occurred" on Place Order even though the order and
  // payment had already been committed. Best-effort + logged, same pattern
  // already used for warehouse allocation just above each call site.
  private async runPostConfirmSideEffects(
    order: { userId: string | null; totalAmount: string },
    orderId: string,
  ) {
    try {
      await this.invoices.generate(orderId);
    } catch (err) {
      this.logger.error(`Invoice generation failed for order ${orderId}`, err instanceof Error ? err.stack : err);
    }
    try {
      await this.notifications.sendOrderConfirmed(orderId);
    } catch (err) {
      this.logger.error(`Order-confirmed notification failed for order ${orderId}`, err instanceof Error ? err.stack : err);
    }
    if (order.userId) {
      try {
        await this.loyalty.awardForOrder(order.userId, orderId, order.totalAmount);
      } catch (err) {
        this.logger.error(`Loyalty award failed for order ${orderId}`, err instanceof Error ? err.stack : err);
      }
    }
  }

  async confirmCodOrder(orderId: string, userId?: string, guestId?: string, guestPhone?: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    this.assertOrderAccess(order, userId, guestId, guestPhone);

    this.logger.log(
      JSON.stringify({
        msg: 'ORDER_CONFIRMATION_ATTEMPT',
        orderId,
        previousStatus: order.status,
        requestedStatus: 'confirmed',
        paymentMethod: 'cod',
        userId: userId ?? order.userId ?? null,
      }),
    );

    const flags = await this.settings.getFeatureFlags() as Array<{ key: string; isEnabled: boolean }>;
    const codEnabled = flags.find((f) => f.key === 'cod_enabled')?.isEnabled ?? true;
    if (!codEnabled) throw new BadRequestException('Cash on delivery is not available');

    if (isAlreadyPlacedOrder(order.status)) {
      return this.getOrderDetail(orderId, userId, guestId, guestPhone);
    }

    if (order.status === 'failed') {
      await this.reopenFailedOrder(orderId);
    } else if (order.status !== 'pending') {
      this.logger.warn(
        JSON.stringify({
          msg: 'ORDER_CONFIRMATION_REJECTED',
          orderId,
          previousStatus: order.status,
          requestedStatus: 'confirmed',
          paymentMethod: 'cod',
          userId: userId ?? order.userId ?? null,
          result: 'refused_non_pending',
        }),
      );
      throw new BadRequestException(CHECKOUT_RETRY_MESSAGE);
    }

    const [payable] = await this.orders.findById(orderId);
    if (!payable || payable.status !== 'pending') {
      throw new BadRequestException(CHECKOUT_RETRY_MESSAGE);
    }

    // The order may have been created for online payment (the shopper closed
    // the gateway and chose COD instead). Add the COD handling fee before the
    // order is confirmed, so the courier collects — and the invoice shows —
    // the full amount owed.
    const bound = await this.bindPaymentMethod(orderId, 'cod');
    if (!bound) throw new BadRequestException(CHECKOUT_RETRY_MESSAGE);

    await this.inventoryLock.commitForOrder(orderId);
    await this.orders.clearItemsReserved(orderId);
    try {
      await this.allocation.allocateForOrder(orderId);
    } catch {
      // Non-blocking
    }
    try {
      await this.orderEngine.transition({
        orderId,
        toStatus: 'confirmed',
        paymentStatus: 'pending',
        actorType: 'customer',
        eventType: 'payment',
        notes: 'COD order confirmed',
        metadata: { paymentMethod: 'cod' },
      });
    } catch (err) {
      this.logger.error(
        JSON.stringify({
          msg: 'ORDER_CONFIRMATION_FAILED',
          orderId,
          previousStatus: payable.status,
          requestedStatus: 'confirmed',
          paymentMethod: 'cod',
          result: err instanceof Error ? err.message : 'unknown',
        }),
      );
      // Still unconfirmed: hand the order back to prepaid (and drop the COD
      // fee) so the shopper can pay online instead of being refused as "COD".
      await this.bindPaymentMethod(orderId, 'online').catch(() => undefined);
      if (err instanceof BadRequestException) throw new BadRequestException(CHECKOUT_RETRY_MESSAGE);
      throw err;
    }
    await this.orders.update(orderId, { paymentMethod: 'cod' } as never);

    await this.recordCouponUsage(order, orderId);

    await this.cart.clearCart(order.userId ?? undefined, order.guestId ?? undefined);
    // The bound row carries the COD fee; loyalty and order events use it.
    await this.schedulePostConfirmSideEffects(bound, orderId);
    this.emitOrderEvents(bound);
    void this.analytics.recordPurchaseForOrder(orderId);
    return this.getOrderDetail(orderId, userId, guestId, guestPhone);
  }

  /**
   * Moves a pending order to `failed` and hands its stock back.
   *
   * Idempotent: a FAILED webhook, a USER_DROPPED webhook and the verify poll
   * can all report the same attempt; only the first one does any work.
   *
   * `notify` is false when the shopper simply closed the payment window —
   * they know they didn't pay, and a "payment failed" email for every closed
   * modal is noise. The notification is best-effort either way: a mail
   * provider hiccup must not turn the verify poll or the webhook into a 500.
   */
  async handlePaymentFailed(orderId: string, opts: { notify?: boolean } = {}) {
    const [order] = await this.orders.findById(orderId);
    if (!order) return;
    if (order.paymentStatus === 'captured') return;
    if (order.status !== 'pending') return;
    await this.inventoryLock.releaseForOrder(orderId);
    await this.orders.clearItemsReserved(orderId);
    await this.orderEngine.transition({
      orderId,
      toStatus: 'failed',
      paymentStatus: 'failed',
      actorType: 'system',
      eventType: 'payment',
      notes: 'Payment failed — reservation released',
    });
    if (opts.notify === false) return;
    try {
      await this.notifications.sendPaymentFailed(orderId);
    } catch (err) {
      this.logger.error(`Payment-failed notification failed for order ${orderId}`, err instanceof Error ? err.stack : err);
    }
  }

  /**
   * Makes a `failed` order payable again for a retry.
   *
   * When an attempt fails, the reservation is released so other shoppers can
   * buy the stock. A retry therefore has to reserve it again, from the order's
   * own line items, BEFORE a new payment session is issued — otherwise the
   * shopper can pay for stock that was sold out from under them, and the
   * capture path confirms the order with nothing held for it.
   *
   * Throws a customer-readable error when the stock is genuinely gone, so the
   * shopper is steered back to the cart instead of into the payment window.
   */
  async reopenFailedOrder(orderId: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== 'failed') return order;

    if (!(await this.inventoryLock.hasActiveReservation(orderId))) {
      const items = await this.orders.getItems(orderId);
      const lines = items
        .filter((i) => i.variantId && i.quantity > 0)
        .map((i) => ({ variantId: i.variantId as string, quantity: i.quantity }));
      if (!lines.length) throw new BadRequestException('This order has no items to pay for.');
      let expiresAt: Date;
      try {
        expiresAt = await this.inventoryLock.reserveForOrder(orderId, lines);
      } catch (err) {
        this.logger.warn(
          `Could not re-reserve stock for retry of order ${orderId}: ${err instanceof Error ? err.message : String(err)}`,
        );
        throw new BadRequestException(
          'Some items in this order are no longer in stock. Please return to your cart and place a new order.',
        );
      }
      await this.orders.updateItemsReserved(orderId);
      await this.orders.update(orderId, { reservationExpiresAt: expiresAt } as never);
    }

    return this.orderEngine.transition({
      orderId,
      toStatus: 'pending',
      paymentStatus: 'pending',
      actorType: 'customer',
      eventType: 'payment',
      notes: 'Payment retried — inventory reserved again',
    });
  }

  async getOrderStatus(orderId: string, userId?: string, guestId?: string, guestPhone?: string) {
    const detail = await this.getOrderDetail(orderId, userId, guestId, guestPhone);
    return {
      status: detail.status,
      paymentStatus: detail.paymentStatus,
      orderId: detail.id,
      orderNumber: detail.orderNumber,
    };
  }

  async getOrderDetail(orderId: string, userId?: string, guestId?: string, guestPhone?: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    this.assertOrderAccess(order, userId, guestId, guestPhone);
    const items = await this.orders.getItems(orderId);
    const history = await this.orders.getStatusHistory(orderId);
    return { ...order, items, statusHistory: history };
  }

  private assertOrderAccess(
    order: { userId: string | null; guestId?: string | null; guestPhone: string | null },
    userId?: string,
    guestId?: string,
    guestPhone?: string,
  ) {
    // Authenticated user — must own the order.
    if (userId) {
      if (order.userId === userId) return;
      throw new NotFoundException('Order not found');
    }
    // Guest — must supply a matching guestId OR guestPhone; empty matches are not accepted.
    if (guestId && guestId.trim() && order.guestId === guestId) return;
    if (guestPhone && guestPhone.trim() && order.guestPhone === guestPhone) return;
    // No identifier provided — deny access.
    throw new NotFoundException('Order not found');
  }
}
