import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { calculateOrderTotals, parseMoney, roundMoney } from '@repo/utils';
import { generateOrderNumber } from '@repo/utils';
import type { CancelOrderInput } from '@repo/types';
import { createDatabase, withTransaction } from '@repo/database';
import { OrdersRepository, type OrderListQuery } from './orders.repository';
import { OrderEngineService } from './order-engine/order-engine.service';
import { CartService } from '../cart/cart.service';
import { PricingService } from '../pricing/pricing.service';
import { InventoryService } from '../inventory/inventory.service';
import { InventoryLockService } from '../inventory/inventory-lock.service';
import { ShippingRepository } from '../shipping/shipping.repository';
import { OrderNotificationService } from '../notifications/order-notification.service';
import { ReturnsRepository } from '../returns/returns.repository';
import { RefundEngineService } from '../returns/refund-engine.service';
import { OmsAnalyticsService } from './oms-analytics/oms-analytics.service';
import { DRIZZLE } from '../../common/constants';
import { resolveCheckoutIdempotency } from '../checkout/checkout-attempt';

const BULK_MAX = 100;

@Injectable()
export class OrdersService {
  constructor(
    private readonly repo: OrdersRepository,
    private readonly engine: OrderEngineService,
    private readonly cart: CartService,
    private readonly pricing: PricingService,
    private readonly inventory: InventoryService,
    private readonly inventoryLock: InventoryLockService,
    private readonly shipping: ShippingRepository,
    private readonly notifications: OrderNotificationService,
    private readonly returns: ReturnsRepository,
    private readonly refundEngine: RefundEngineService,
    private readonly analytics: OmsAnalyticsService,
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
  ) {}

  async validateCheckout(userId: string | undefined, guestId: string | undefined, input: { shippingAddress: Record<string, unknown>; couponCode?: string }) {
    const cart = await this.cart.getCart(userId, guestId);
    if (!cart.items.length) throw new BadRequestException('Cart is empty');
    let discount = 0;
    let couponId: string | undefined;
    if (input.couponCode && userId) {
      const applied = await this.pricing.applyCoupon(input.couponCode, parseMoney(cart.subtotal), userId);
      discount = parseMoney(applied.discount);
      couponId = applied.couponId;
    }
    const items = cart.items.map((i) => ({
      price: parseMoney(i.product.pricing.sellingPrice),
      quantity: i.quantity,
      gstRate: parseMoney(i.product.pricing.gstRate),
    }));
    const totals = calculateOrderTotals(items, discount, 0, false);
    const stock = await this.inventory.getStockBatch(cart.items.map((i) => i.product.variantId));
    for (const item of cart.items) {
      const row = stock.get(item.product.variantId);
      if (!row) throw new BadRequestException('Inventory not found');
      if (row.available < item.quantity) {
        throw new BadRequestException({
          message: 'Insufficient stock',
          variantId: item.product.variantId,
          available: row.available,
        });
      }
    }
    return { cart, totals, discount: discount.toFixed(2), couponId, shippingAddress: input.shippingAddress, valid: true };
  }

  async createOrder(userId: string, input: { shippingAddress: Record<string, unknown>; billingAddress?: Record<string, unknown>; couponCode?: string; idempotencyKey: string; notes?: string }) {
    const [existing] = await this.repo.findByIdempotency(input.idempotencyKey);
    if (existing && resolveCheckoutIdempotency(existing.status) === 'reuse') {
      return this.getOrderDetail(existing.id, userId);
    }

    const validation = await this.validateCheckout(userId, undefined, { shippingAddress: input.shippingAddress, couponCode: input.couponCode });
    const cart = validation.cart;
    const variants = await this.repo.getVariants(cart.items.map((i) => i.product.variantId));
    const variantMap = new Map(variants.map((v) => [v.variant.id, v]));
    for (const item of cart.items) {
      if (!variantMap.get(item.product.variantId)) throw new BadRequestException('Invalid cart item');
    }

    // Stock reservation, order row, and order items must succeed or fail together — otherwise a
    // mid-sequence failure can strand reserved stock with no order, or an order with no items.
    const orderId = await withTransaction(this.drizzle.db, async (tx) => {
      // Re-check idempotency inside the transaction to close the race between the pre-check above
      // and this write (two concurrent requests with the same key could otherwise both pass).
      const [existing] = await this.repo.findByIdempotency(input.idempotencyKey, tx);
      if (existing) {
        if (resolveCheckoutIdempotency(existing.status) === 'reuse') return existing.id;
        await this.repo.update(existing.id, { idempotencyKey: null }, tx);
      }

      const sequence = await this.repo.nextOrderSequence(tx);
      const orderNumber = generateOrderNumber(sequence);

      const [order] = await this.repo.create({
        orderNumber, userId, status: 'pending', paymentStatus: 'pending', fulfillmentStatus: 'unfulfilled',
        channel: 'web',
        subtotal: validation.totals.subtotal.toFixed(2), discountAmount: validation.discount,
        shippingAmount: '0', taxAmount: validation.totals.totalTax.toFixed(2),
        cgst: validation.totals.cgst.toFixed(2), sgst: validation.totals.sgst.toFixed(2), igst: validation.totals.igst.toFixed(2),
        totalAmount: validation.totals.total.toFixed(2), shippingAddress: input.shippingAddress,
        billingAddress: input.billingAddress ?? input.shippingAddress, couponId: validation.couponId,
        idempotencyKey: input.idempotencyKey, notes: input.notes,
      } as never, tx);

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
          totalPrice: roundMoney(parseMoney(item.product.pricing.sellingPrice) * item.quantity).toFixed(2),
          gstRate: item.product.pricing.gstRate,
          hsnCode: item.product.pricing.hsnCode,
          reservedQuantity: item.quantity,
        };
      });
      await this.repo.addItems(orderItemsData as never, tx);

      // Reserve via InventoryLockService (not inventory.reserveStockBatch directly) so a
      // `reserved_stock` row exists for this order — cancelOrder/adminCancel and the payment
      // confirm/fail flows all release or commit reservations by looking them up via orderId.
      // Reserving stock without that row previously left it permanently locked on cancel, and
      // silently un-decremented on payment (see checkout.service.ts's own use of the same call).
      await this.inventoryLock.reserveForOrder(
        order!.id,
        cart.items.map((i) => ({ variantId: i.product.variantId, quantity: i.quantity })),
        undefined,
        tx,
      );

      await this.engine.recordCreated(order!.id, 'Order created (legacy path)', 'customer', tx);
      return order!.id;
    });

    return this.getOrderDetail(orderId, userId);
  }

  async listOrders(userId: string, query: OrderListQuery = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = (page - 1) * limit;
    const rows = await this.repo.listByUser(userId, limit, offset, query);
    const [countRow] = await this.repo.countByUser(userId, query.status);

    // itemCount was previously hardcoded to 0 and the order card showed no
    // product thumbnail/name at all — a customer scanning their order
    // history couldn't tell orders apart without opening each one. One
    // batch query for the whole page, then grouped in memory by orderId.
    const items = await this.repo.getItemsForOrders(rows.map((o) => o.id));
    const itemsByOrder = new Map<string, typeof items>();
    for (const item of items) {
      const list = itemsByOrder.get(item.orderId) ?? [];
      list.push(item);
      itemsByOrder.set(item.orderId, list);
    }

    return {
      data: rows.map((o) => {
        const orderItemsList = itemsByOrder.get(o.id) ?? [];
        return {
          id: o.id,
          orderNumber: o.orderNumber,
          status: o.status,
          paymentStatus: o.paymentStatus,
          totalAmount: o.totalAmount,
          createdAt: o.createdAt.toISOString(),
          itemCount: orderItemsList.length,
          // Capped preview — the order card shows thumbnails, not a full
          // line-item breakdown (that's what the detail page is for).
          itemsPreview: orderItemsList.slice(0, 3).map((i) => ({
            productName: i.productName,
            imageUrl: i.imageUrl,
            productSlug: i.productSlug,
            quantity: i.quantity,
          })),
        };
      }),
      meta: { page, limit, total: countRow?.count ?? 0 },
    };
  }

  private canCancel(order: { status: string; fulfillmentStatus: string }) {
    return ['pending', 'confirmed', 'processing', 'packed', 'ready_to_ship'].includes(order.status)
      && ['unfulfilled', 'packed'].includes(order.fulfillmentStatus);
  }

  private async canReturn(orderId: string, userId: string, order: { status: string; userId: string | null }) {
    if (!userId || order.userId !== userId) return false;
    if (!['delivered', 'shipped', 'out_for_delivery', 'completed'].includes(order.status)) return false;
    const open = await this.returns.findOpenByOrder(orderId);
    return open.length === 0;
  }

  private customerName(row: {
    guestPhone: string | null;
    customerFirstName?: string | null;
    customerLastName?: string | null;
    customerEmail?: string | null;
    customerPhone?: string | null;
    shippingAddress?: unknown;
  }) {
    const first = row.customerFirstName?.trim();
    const last = row.customerLastName?.trim();
    if (first || last) return [first, last].filter(Boolean).join(' ');
    const addr = row.shippingAddress as { fullName?: string } | undefined;
    if (addr?.fullName) return addr.fullName;
    const phone = row.customerPhone ?? row.guestPhone;
    if (phone) return `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`;
    return row.customerEmail ?? 'Guest';
  }

  async getOrderDetail(id: string, userId?: string) {
    const [order] = await this.repo.findById(id);
    if (!order) throw new NotFoundException('Order not found');
    if (userId && order.userId !== userId) throw new NotFoundException('Order not found');
    const items = await this.repo.getItems(id);
    const history = await this.repo.getStatusHistory(id);
    const [shipment] = await this.shipping.findByOrder(id);

    let customerName = 'Guest';
    let customerEmail = '';
    let customerPhone: string | null = order.guestPhone ?? null;
    if (order.userId) {
      const [customer] = await this.repo.findCustomer(order.userId);
      if (customer) {
        customerName =
          [customer.firstName, customer.lastName].filter(Boolean).join(' ') ||
          customer.phone ||
          customer.email ||
          'Guest';
        customerEmail = customer.email ?? '';
        customerPhone = customer.phone;
      }
    }
    if (!customerEmail) {
      const addr = order.shippingAddress as { email?: string };
      if (addr?.email) customerEmail = addr.email;
    }
    if (customerName === 'Guest') {
      const addr = order.shippingAddress as { fullName?: string };
      if (addr?.fullName) customerName = addr.fullName;
    }

    const statusHistory = history.map((h) => ({
      id: h.id,
      eventType: h.eventType,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      paymentStatusFrom: h.paymentStatusFrom,
      paymentStatusTo: h.paymentStatusTo,
      fulfillmentStatusFrom: h.fulfillmentStatusFrom,
      fulfillmentStatusTo: h.fulfillmentStatusTo,
      actorType: h.actorType,
      notes: h.notes,
      createdAt: h.createdAt.toISOString(),
    }));

    const shipmentInfo = shipment
      ? {
          id: shipment.id,
          awbCode: shipment.awbCode,
          courierName: shipment.courierName,
          courierId: shipment.courierId,
          labelUrl: shipment.labelUrl,
          status: shipment.status,
          trackingUrl:
            shipment.trackingUrl ??
            (shipment.awbCode ? `https://shiprocket.co/tracking/${shipment.awbCode}` : null),
          estimatedDelivery: null,
          shiprocketShipmentId: shipment.shiprocketShipmentId,
          warehouseId: shipment.warehouseId,
        }
      : null;

    return {
      ...order,
      customerName,
      customerEmail,
      customerPhone,
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
      items,
      statusHistory,
      shipment: shipmentInfo,
      paymentMethod: order.paymentMethod ?? null,
      canCancel: this.canCancel(order),
      canReturn: userId ? await this.canReturn(id, userId, order) : false,
      allowedTransitions: this.engine.getAllowedTransitions(order.status),
      warehouseId: order.warehouseId,
      invoiceUrl: `/orders/${id}/invoice`,
    };
  }

  /**
   * Public, unauthenticated order lookup for the /track-order page's
   * logged-out flow — by design returns a narrower payload than
   * getOrderDetail (no full address, no payment method) and only after the
   * caller proves they know a contact detail that matches the order, not
   * just the order number alone (order numbers are sequential, so knowing
   * one isn't proof of ownership). Every failure path — order number doesn't
   * exist, or it exists but the contact doesn't match — throws the exact
   * same generic message, so a scripted attempt can't distinguish "wrong
   * order number" from "right order number, wrong contact" and enumerate
   * valid order numbers by binary search. Rate-limited at the controller.
   */
  async trackGuestOrder(orderNumberRaw: string, contactRaw: string) {
    const orderNumber = orderNumberRaw.trim();
    const contact = contactRaw.trim().toLowerCase();
    const isEmail = contact.includes('@');
    // Same normalization as addressSchema (packages/types) so a phone typed
    // with +91/91/0 or spaces still matches what checkout stored.
    const normalizedPhone = contact.replace(/[\s-]/g, '').replace(/^(?:\+91|91|0)/, '');
    const notFoundMessage = "We couldn't find an order matching those details.";

    if (!orderNumber || !contact) throw new NotFoundException(notFoundMessage);

    const [order] = await this.repo.findByNumberInsensitive(orderNumber);
    if (!order) throw new NotFoundException(notFoundMessage);

    const shippingAddress = (order.shippingAddress ?? {}) as { phone?: string; email?: string };
    let matched =
      (isEmail && shippingAddress.email?.toLowerCase() === contact) ||
      (!isEmail && shippingAddress.phone === normalizedPhone) ||
      (!isEmail && order.guestPhone === normalizedPhone) ||
      false;

    if (!matched && order.userId) {
      const [customer] = await this.repo.findCustomer(order.userId);
      if (customer) {
        matched =
          (isEmail && customer.email?.toLowerCase() === contact) ||
          (!isEmail && customer.phone === normalizedPhone);
      }
    }

    if (!matched) throw new NotFoundException(notFoundMessage);

    const items = await this.repo.getItems(order.id);
    const [shipment] = await this.shipping.findByOrder(order.id);

    return {
      orderNumber: order.orderNumber,
      status: order.status,
      createdAt: order.createdAt.toISOString(),
      items: items.map((i) => ({
        productName: i.productName,
        imageUrl: i.imageUrl,
        productSlug: i.productSlug,
        quantity: i.quantity,
      })),
      shipment: shipment
        ? {
            awbCode: shipment.awbCode,
            courierName: shipment.courierName,
            status: shipment.status,
            trackingUrl:
              shipment.trackingUrl ??
              (shipment.awbCode ? `https://shiprocket.co/tracking/${shipment.awbCode}` : null),
          }
        : null,
    };
  }

  async cancelOrder(id: string, userId: string, input: CancelOrderInput = {}) {
    const [order] = await this.repo.findById(id);
    if (!order || order.userId !== userId) throw new NotFoundException('Order not found');
    if (!this.canCancel(order)) {
      throw new BadRequestException('This order cannot be cancelled');
    }
    await this.cancelWithRefundIfPaid(order, {
      actorType: 'customer',
      actorId: userId,
      reason: input.reason ?? 'Cancelled by customer',
    });
    return this.getOrderDetail(id, userId);
  }

  async adminCancel(id: string, adminId: string, reason?: string) {
    const [order] = await this.repo.findById(id);
    if (!order) throw new NotFoundException('Order not found');
    if (!this.canCancel(order)) {
      throw new BadRequestException('This order cannot be cancelled');
    }
    await this.cancelWithRefundIfPaid(order, {
      actorType: 'admin',
      actorId: adminId,
      reason: reason ?? 'Cancelled by admin',
    });
    return this.getOrderDetail(id);
  }

  /**
   * Cancels an order and, if payment has already been captured, issues a
   * full refund through RefundEngineService as part of the same cancel
   * action — a customer/admin cancelling a paid order must never be left in
   * a state where the order shows "cancelled" but the money is still held
   * at the gateway. Orders that haven't captured payment (COD, or online
   * payment never completed) just transition straight to "cancelled" as
   * before — nothing to refund.
   */
  private async cancelWithRefundIfPaid(
    order: { id: string; paymentStatus: string; orderNumber: string },
    input: { actorType: 'customer' | 'admin'; actorId: string; reason: string },
  ) {
    if (order.paymentStatus === 'captured') {
      // processRefund transitions the order to refunded/partially_refunded
      // itself (order-lifecycle allows confirmed/processing/packed/
      // ready_to_ship -> refunded directly) and sends the refund
      // notification — do this before releasing inventory so a failed
      // refund (e.g. gateway down) leaves the order untouched rather than
      // "cancelled" with stock released but no refund issued.
      await this.refundEngine.processRefund({
        orderId: order.id,
        reason: input.reason,
        adminId: input.actorType === 'admin' ? input.actorId : undefined,
      });
      // A captured order has already been confirmed, so commitForOrder consumed
      // its reservation rows and sold the units out of available stock.
      // releaseForOrder used to run here and find nothing to release, silently
      // losing that inventory on every refunded order. restoreStockForOrder
      // handles the committed case by restocking from order_items instead.
      await this.inventoryLock.restoreStockForOrder(order.id);
      await this.repo.clearItemsReserved(order.id);
      await this.notifications.sendOrderCancelled(order.id);
      return;
    }

    await this.inventoryLock.restoreStockForOrder(order.id);
    await this.repo.clearItemsReserved(order.id);
    await this.engine.transition({
      orderId: order.id,
      toStatus: 'cancelled',
      actorType: input.actorType,
      actorId: input.actorId,
      notes: input.reason,
    });
    await this.notifications.sendOrderCancelled(order.id);
  }

  async adminTransition(id: string, status: string, adminId: string, notes?: string) {
    await this.engine.transition({
      orderId: id,
      toStatus: status,
      actorType: 'admin',
      actorId: adminId,
      notes: notes ?? `Status updated to ${status}`,
    });
    return this.getOrderDetail(id);
  }

  async reorder(id: string, userId: string) {
    const [order] = await this.repo.findById(id);
    if (!order || order.userId !== userId) throw new NotFoundException('Order not found');
    const items = await this.repo.getItems(id);
    for (const item of items) {
      await this.cart.addItem(item.variantId, item.quantity, userId);
    }
    return { message: 'Items added to cart', itemCount: items.length };
  }

  async listAllOrders(query: OrderListQuery = {}) {
    const { rows, total, page, limit } = await this.repo.listAdmin(query);
    return {
      items: rows.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        customerName: this.customerName(o),
        customerEmail: o.customerEmail ?? o.guestPhone ?? '',
        customerPhone: o.customerPhone,
        status: o.status,
        paymentStatus: o.paymentStatus,
        fulfillmentStatus: o.fulfillmentStatus,
        paymentMethod: o.paymentMethod,
        totalAmount: o.totalAmount,
        itemCount: o.itemCount,
        warehouseId: o.warehouseId,
        channel: o.channel,
        createdAt: o.createdAt.toISOString(),
      })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async getDashboardSummary() {
    const [summary] = await this.repo.getDashboardSummary();
    return summary ?? {
      totalOrders: 0,
      todayOrders: 0,
      pendingOrders: 0,
      confirmedOrders: 0,
      processingOrders: 0,
      shippedOrders: 0,
      failedPayments: 0,
      codOrders: 0,
      todayRevenue: '0',
    };
  }

  getOmsKpis(range?: string) {
    return this.analytics.getKpis(range);
  }

  getOmsSla() {
    return this.analytics.getSlaDashboard();
  }

  getOmsReports(range?: string) {
    return this.analytics.getReports(range);
  }

  async bulkTransition(orderIds: string[], status: string, adminId: string, notes?: string) {
    const ids = [...new Set(orderIds)].slice(0, BULK_MAX);
    if (!ids.length) throw new BadRequestException('No orders selected');
    const results: Array<{ id: string; ok: boolean; error?: string }> = [];
    for (const id of ids) {
      try {
        await this.adminTransition(id, status, adminId, notes ?? `Bulk status → ${status}`);
        results.push({ id, ok: true });
      } catch (err) {
        results.push({ id, ok: false, error: err instanceof Error ? err.message : 'Failed' });
      }
    }
    return {
      total: ids.length,
      succeeded: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      results,
    };
  }

  async bulkCancel(orderIds: string[], adminId: string, reason?: string) {
    const ids = [...new Set(orderIds)].slice(0, BULK_MAX);
    if (!ids.length) throw new BadRequestException('No orders selected');
    const results: Array<{ id: string; ok: boolean; error?: string }> = [];
    for (const id of ids) {
      try {
        await this.adminCancel(id, adminId, reason ?? 'Bulk cancelled by admin');
        results.push({ id, ok: true });
      } catch (err) {
        results.push({ id, ok: false, error: err instanceof Error ? err.message : 'Failed' });
      }
    }
    return {
      total: ids.length,
      succeeded: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      results,
    };
  }

  async exportOrdersCsv(input: { orderIds?: string[]; query?: OrderListQuery }) {
    const rows = input.orderIds?.length
      ? await this.repo.findByIds(input.orderIds.slice(0, 2000))
      : await this.repo.listForExport(input.query ?? {}, 2000);

    const header = [
      'orderNumber',
      'status',
      'paymentStatus',
      'fulfillmentStatus',
      'paymentMethod',
      'channel',
      'warehouseId',
      'customerName',
      'customerEmail',
      'customerPhone',
      'totalAmount',
      'createdAt',
    ];
    const escape = (v: unknown) => {
      const s = v == null ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      header.join(','),
      ...rows.map((o) =>
        [
          o.orderNumber,
          o.status,
          o.paymentStatus,
          o.fulfillmentStatus,
          o.paymentMethod,
          o.channel,
          o.warehouseId,
          this.customerName(o),
          o.customerEmail ?? o.guestPhone ?? '',
          o.customerPhone ?? '',
          o.totalAmount,
          o.createdAt.toISOString(),
        ]
          .map(escape)
          .join(','),
      ),
    ];
    return { csv: lines.join('\n'), count: rows.length };
  }
}
