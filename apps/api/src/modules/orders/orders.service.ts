import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { calculateOrderTotals, parseMoney, roundMoney } from '@repo/utils';
import { generateOrderNumber } from '@repo/utils';
import type { CancelOrderInput } from '@repo/types';
import { OrdersRepository, type OrderListQuery } from './orders.repository';
import { CartService } from '../cart/cart.service';
import { PricingService } from '../pricing/pricing.service';
import { InventoryService } from '../inventory/inventory.service';
import { InventoryLockService } from '../inventory/inventory-lock.service';
import { ShippingRepository } from '../shipping/shipping.repository';
import { OrderNotificationService } from '../notifications/order-notification.service';
import { ReturnsRepository } from '../returns/returns.repository';

@Injectable()
export class OrdersService {
  constructor(
    private readonly repo: OrdersRepository,
    private readonly cart: CartService,
    private readonly pricing: PricingService,
    private readonly inventory: InventoryService,
    private readonly inventoryLock: InventoryLockService,
    private readonly shipping: ShippingRepository,
    private readonly notifications: OrderNotificationService,
    private readonly returns: ReturnsRepository,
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
    const items = cart.items.map((i) => ({ price: parseMoney(i.price), quantity: i.quantity, gstRate: 18 }));
    const totals = calculateOrderTotals(items, discount, 0, false);
    const stock = await this.inventory.getStockBatch(cart.items.map((i) => i.variantId));
    for (const item of cart.items) {
      const row = stock.get(item.variantId);
      if (!row) throw new BadRequestException('Inventory not found');
      if (row.available < item.quantity) {
        throw new BadRequestException({ message: 'Insufficient stock', variantId: item.variantId, available: row.available });
      }
    }
    return { cart, totals, discount: discount.toFixed(2), couponId, shippingAddress: input.shippingAddress, valid: true };
  }

  async createOrder(userId: string, input: { shippingAddress: Record<string, unknown>; billingAddress?: Record<string, unknown>; couponCode?: string; idempotencyKey: string; notes?: string }) {
    const [existing] = await this.repo.findByIdempotency(input.idempotencyKey);
    if (existing) return this.getOrderDetail(existing.id, userId);

    const validation = await this.validateCheckout(userId, undefined, { shippingAddress: input.shippingAddress, couponCode: input.couponCode });
    const cart = validation.cart;
    const [countRow] = await this.repo.countAll();
    const orderNumber = generateOrderNumber((countRow?.count ?? 0) + 1);

    await this.inventory.reserveStockBatch(cart.items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })));

    const [order] = await this.repo.create({
      orderNumber, userId, status: 'pending', paymentStatus: 'pending', fulfillmentStatus: 'unfulfilled',
      subtotal: validation.totals.subtotal.toFixed(2), discountAmount: validation.discount,
      shippingAmount: '0', taxAmount: validation.totals.totalTax.toFixed(2),
      cgst: validation.totals.cgst.toFixed(2), sgst: validation.totals.sgst.toFixed(2), igst: validation.totals.igst.toFixed(2),
      totalAmount: validation.totals.total.toFixed(2), shippingAddress: input.shippingAddress,
      billingAddress: input.billingAddress ?? input.shippingAddress, couponId: validation.couponId,
      idempotencyKey: input.idempotencyKey, notes: input.notes,
    } as never);

    const orderItemsData = [];
    const variants = await this.repo.getVariants(cart.items.map((i) => i.variantId));
    const variantMap = new Map(variants.map((v) => [v.variant.id, v]));
    for (const item of cart.items) {
      const v = variantMap.get(item.variantId);
      if (!v) throw new BadRequestException('Invalid cart item');
      orderItemsData.push({
        orderId: order!.id, variantId: item.variantId, productName: v!.product.name,
        variantSku: v!.variant.sku, variantAttributes: v!.variant.attributes,
        quantity: item.quantity, unitPrice: item.price, totalPrice: roundMoney(parseMoney(item.price) * item.quantity).toFixed(2),
        gstRate: v!.product.gstRate ?? '18.00', hsnCode: v!.product.hsnCode,
      });
    }
    await this.repo.addItems(orderItemsData as never);
    return this.getOrderDetail(order!.id, userId);
  }

  async listOrders(userId: string, query: OrderListQuery = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = (page - 1) * limit;
    const rows = await this.repo.listByUser(userId, limit, offset, query);
    const [countRow] = await this.repo.countByUser(userId, query.status);
    return {
      data: rows.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        paymentStatus: o.paymentStatus,
        totalAmount: o.totalAmount,
        createdAt: o.createdAt.toISOString(),
        itemCount: 0,
      })),
      meta: { page, limit, total: countRow?.count ?? 0 },
    };
  }

  private canCancel(order: { status: string; fulfillmentStatus: string }) {
    return ['pending', 'confirmed'].includes(order.status) && order.fulfillmentStatus === 'unfulfilled';
  }

  private async canReturn(orderId: string, userId: string, order: { status: string; userId: string | null }) {
    if (!userId || order.userId !== userId) return false;
    if (!['delivered', 'shipped'].includes(order.status)) return false;
    const open = await this.returns.findOpenByOrder(orderId);
    return open.length === 0;
  }

  async getOrderDetail(id: string, userId?: string) {
    const [order] = await this.repo.findById(id);
    if (!order) throw new NotFoundException('Order not found');
    if (userId && order.userId !== userId) throw new NotFoundException('Order not found');
    const items = await this.repo.getItems(id);
    const history = await this.repo.getStatusHistory(id);
    const [shipment] = await this.shipping.findByOrder(id);

    const statusHistory = history.map((h) => ({
      id: h.id,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      notes: h.notes,
      createdAt: h.createdAt.toISOString(),
    }));

    const shipmentInfo = shipment
      ? {
          awbCode: shipment.awbCode,
          courierName: shipment.courierName,
          trackingUrl: shipment.awbCode ? `https://shiprocket.co/tracking/${shipment.awbCode}` : null,
          estimatedDelivery: null,
        }
      : null;

    return {
      ...order,
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
      items,
      statusHistory,
      shipment: shipmentInfo,
      paymentMethod: order.paymentMethod ?? null,
      canCancel: this.canCancel(order),
      canReturn: userId ? await this.canReturn(id, userId, order) : false,
      invoiceUrl: `/orders/${id}/invoice`,
    };
  }

  async cancelOrder(id: string, userId: string, input: CancelOrderInput = {}) {
    const [order] = await this.repo.findById(id);
    if (!order || order.userId !== userId) throw new NotFoundException('Order not found');
    if (!this.canCancel(order)) {
      throw new BadRequestException('This order cannot be cancelled');
    }
    await this.inventoryLock.releaseForOrder(id);
    await this.repo.update(id, { status: 'cancelled' } as never);
    await this.repo.addStatusHistory({
      orderId: id,
      fromStatus: order.status,
      toStatus: 'cancelled',
      notes: input.reason ?? 'Cancelled by customer',
    });
    await this.notifications.sendOrderCancelled(id);
    return this.getOrderDetail(id, userId);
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

  async listAllOrders(page = 1, limit = 20) {
    const offset = (page - 1) * limit;
    return this.repo.listAll(limit, offset);
  }
}
