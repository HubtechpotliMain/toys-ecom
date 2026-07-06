import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { calculateOrderTotals, parseMoney, roundMoney } from '@repo/utils';
import { generateOrderNumber } from '@repo/utils';
import { OrdersRepository } from './orders.repository';
import { CartService } from '../cart/cart.service';
import { PricingService } from '../pricing/pricing.service';
import { InventoryService } from '../inventory/inventory.service';

@Injectable()
export class OrdersService {
  constructor(
    private readonly repo: OrdersRepository,
    private readonly cart: CartService,
    private readonly pricing: PricingService,
    private readonly inventory: InventoryService,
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
    for (const item of cart.items) await this.inventory.getStock(item.variantId);
    return { cart, totals, discount: discount.toFixed(2), couponId, shippingAddress: input.shippingAddress, valid: true };
  }

  async createOrder(userId: string, input: { shippingAddress: Record<string, unknown>; billingAddress?: Record<string, unknown>; couponCode?: string; idempotencyKey: string; notes?: string }) {
    const [existing] = await this.repo.findByIdempotency(input.idempotencyKey);
    if (existing) return this.getOrderDetail(existing.id, userId);

    const validation = await this.validateCheckout(userId, undefined, { shippingAddress: input.shippingAddress, couponCode: input.couponCode });
    const cart = validation.cart;
    const allOrders = await this.repo.countOrders();
    const orderNumber = generateOrderNumber(allOrders.length + 1);

    for (const item of cart.items) await this.inventory.reserveStock(item.variantId, item.quantity);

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
    for (const item of cart.items) {
      const [v] = await this.repo.getVariant(item.variantId);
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

  async listOrders(userId: string, page = 1, limit = 20) {
    const offset = (page - 1) * limit;
    const rows = await this.repo.listByUser(userId, limit, offset);
    return rows.map((o) => ({ id: o.id, orderNumber: o.orderNumber, status: o.status, paymentStatus: o.paymentStatus, totalAmount: o.totalAmount, createdAt: o.createdAt }));
  }

  async getOrderDetail(id: string, userId?: string) {
    const [order] = await this.repo.findById(id);
    if (!order) throw new NotFoundException('Order not found');
    if (userId && order.userId !== userId) throw new NotFoundException('Order not found');
    const items = await this.repo.getItems(id);
    return { ...order, items };
  }

  async listAllOrders(page = 1, limit = 20) {
    const offset = (page - 1) * limit;
    return this.repo.listAll(limit, offset);
  }
}
