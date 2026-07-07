import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateReturnInput,
  RefundDetail,
  RefundSummary,
  ReturnDetail,
  ReturnEligibility,
  ReturnSummary,
} from '@repo/types';
import { ReturnsRepository } from './returns.repository';
import { OrdersRepository } from '../orders/orders.repository';
import { OrderNotificationService } from '../notifications/order-notification.service';
import { SettingsService } from '../settings/settings.service';

const DEFAULT_RETURN_WINDOW_DAYS = 7;

@Injectable()
export class ReturnsService {
  constructor(
    private readonly repo: ReturnsRepository,
    private readonly orders: OrdersRepository,
    private readonly notifications: OrderNotificationService,
    private readonly settings: SettingsService,
  ) {}

  private async returnWindowDays(): Promise<number> {
    try {
      const settings = await this.settings.getPublicSettings() as Record<string, unknown>;
      const val = settings.return_window_days;
      if (typeof val === 'number') return val;
      if (typeof val === 'string') return parseInt(val, 10) || DEFAULT_RETURN_WINDOW_DAYS;
    } catch {
      // use default
    }
    return DEFAULT_RETURN_WINDOW_DAYS;
  }

  private deliveryDate(order: { status: string; updatedAt: Date; metadata?: unknown }) {
    const meta = (order.metadata ?? {}) as { deliveredAt?: string };
    if (meta.deliveredAt) return new Date(meta.deliveredAt);
    if (order.status === 'delivered') return order.updatedAt;
    return null;
  }

  async checkEligibility(orderId: string, userId: string): Promise<ReturnEligibility> {
    const [order] = await this.orders.findById(orderId);
    if (!order || order.userId !== userId) throw new NotFoundException('Order not found');

    const windowDays = await this.returnWindowDays();
    const deliveredAt = this.deliveryDate(order);
    const daysSince = deliveredAt
      ? Math.floor((Date.now() - deliveredAt.getTime()) / 86400000)
      : null;

    const open = await this.repo.findOpenByOrder(orderId);
    const returnedQty = await this.repo.returnedQtyByOrderItem(orderId);
    const returnedMap = new Map(returnedQty.map((r) => [r.orderItemId, r.qty]));
    const items = await this.orders.getItems(orderId);

    const eligibleStatus = ['delivered', 'shipped'].includes(order.status);
    const withinWindow = daysSince !== null && daysSince <= windowDays;
    const noOpenReturn = open.length === 0;

    let reason: string | undefined;
    if (!eligibleStatus) reason = 'Order must be shipped or delivered';
    else if (!withinWindow) reason = `Return window is ${windowDays} days after delivery`;
    else if (!noOpenReturn) reason = 'An open return already exists for this order';

    return {
      eligible: eligibleStatus && withinWindow && noOpenReturn,
      orderId,
      orderNumber: order.orderNumber,
      returnWindowDays: windowDays,
      daysSinceDelivery: daysSince,
      reason,
      items: items.map((i) => ({
        orderItemId: i.id,
        productName: i.productName,
        maxQuantity: i.quantity,
        alreadyReturned: returnedMap.get(i.id) ?? 0,
      })),
    };
  }

  async create(userId: string, input: CreateReturnInput): Promise<ReturnDetail> {
    const eligibility = await this.checkEligibility(input.orderId, userId);
    if (!eligibility.eligible) {
      throw new BadRequestException(eligibility.reason ?? 'Order is not eligible for return');
    }

    const orderItems = await this.orders.getItems(input.orderId);
    const itemMap = new Map(orderItems.map((i) => [i.id, i]));

    for (const item of input.items) {
      const orderItem = itemMap.get(item.orderItemId);
      if (!orderItem) throw new BadRequestException('Invalid order item');
      const eligItem = eligibility.items.find((e) => e.orderItemId === item.orderItemId);
      const max = (eligItem?.maxQuantity ?? 0) - (eligItem?.alreadyReturned ?? 0);
      if (item.quantity > max) {
        throw new BadRequestException(`Quantity exceeds returnable amount for ${orderItem.productName}`);
      }
    }

    const statusLog = [{ status: 'requested' as const, at: new Date().toISOString() }];
    const [ret] = await this.repo.create({
      orderId: input.orderId,
      userId,
      status: 'requested',
      reason: input.reason,
      notes: input.notes ?? null,
      metadata: { imageUrls: input.imageUrls ?? [], statusLog },
    });

    const [order] = await this.orders.findById(input.orderId);

    const returnItemsData = input.items.map((item) => {
      const oi = itemMap.get(item.orderItemId)!;
      return {
        returnId: ret!.id,
        orderItemId: item.orderItemId,
        variantId: oi.variantId,
        quantity: item.quantity,
        reason: item.reason ?? input.reason,
      };
    });
    await this.repo.addItems(returnItemsData);
    await this.notifications.sendReturnSubmittedForOrder(userId, input.orderId, order!.orderNumber);
    return this.getDetail(ret!.id, userId);
  }

  async list(userId: string, page = 1, limit = 20): Promise<ReturnSummary[]> {
    const offset = (page - 1) * limit;
    const rows = await this.repo.listByUser(userId, limit, offset);
    return rows.map(({ ret, order }) => ({
      id: ret.id,
      orderId: ret.orderId,
      orderNumber: order.orderNumber,
      status: ret.status as ReturnSummary['status'],
      reason: ret.reason,
      createdAt: ret.createdAt.toISOString(),
      refundAmount: null,
    }));
  }

  async getDetail(id: string, userId: string): Promise<ReturnDetail> {
    const [ret] = await this.repo.findById(id);
    if (!ret || ret.userId !== userId) throw new NotFoundException('Return not found');
    const [order] = await this.orders.findById(ret.orderId);
    const items = await this.repo.getItems(id);
    const [refundRow] = await this.repo.findRefundByReturn(id);

    const meta = (ret.metadata ?? {}) as { statusLog?: Array<{ status: string; at: string; note?: string }> };
    const statusHistory = (meta.statusLog ?? [{ status: ret.status, at: ret.createdAt.toISOString() }]).map((e) => ({
      status: e.status as ReturnDetail['status'],
      at: e.at,
      note: e.note ?? null,
    }));

    return {
      id: ret.id,
      orderId: ret.orderId,
      orderNumber: order?.orderNumber ?? '',
      status: ret.status as ReturnDetail['status'],
      reason: ret.reason,
      notes: ret.notes,
      createdAt: ret.createdAt.toISOString(),
      items: items.map(({ item, orderItem }) => ({
        id: item.id,
        orderItemId: item.orderItemId,
        productName: orderItem.productName,
        quantity: item.quantity,
        reason: item.reason,
      })),
      refund: refundRow?.refund
        ? {
            id: refundRow.refund.id,
            amount: refundRow.refund.amount,
            status: refundRow.refund.status,
            processedAt: refundRow.refund.processedAt?.toISOString() ?? null,
          }
        : null,
      statusHistory,
    };
  }

  async cancel(id: string, userId: string) {
    const [ret] = await this.repo.findById(id);
    if (!ret || ret.userId !== userId) throw new NotFoundException('Return not found');
    if (ret.status !== 'requested') throw new BadRequestException('Only requested returns can be cancelled');
    const meta = (ret.metadata ?? {}) as { statusLog?: Array<{ status: string; at: string }> };
    const statusLog = [...(meta.statusLog ?? []), { status: 'cancelled', at: new Date().toISOString() }];
    await this.repo.updateReturn(id, { status: 'cancelled', metadata: { ...meta, statusLog } });
    return { message: 'Return cancelled' };
  }

  async listRefunds(userId: string, page = 1, limit = 20): Promise<RefundSummary[]> {
    const offset = (page - 1) * limit;
    const rows = await this.repo.listRefundsByUser(userId, limit, offset);
    return rows.map(({ refund, order }) => ({
      id: refund.id,
      orderId: refund.orderId,
      orderNumber: order.orderNumber,
      amount: refund.amount,
      status: refund.status,
      reason: refund.reason,
      processedAt: refund.processedAt?.toISOString() ?? null,
      createdAt: refund.createdAt.toISOString(),
    }));
  }

  async getRefund(id: string, userId: string): Promise<RefundDetail> {
    const [row] = await this.repo.findRefundById(id);
    if (!row || row.order.userId !== userId) throw new NotFoundException('Refund not found');
    const { refund, order } = row;
    const timeline = [
      { status: 'pending', at: refund.createdAt.toISOString(), note: refund.reason },
      ...(refund.processedAt
        ? [{ status: refund.status, at: refund.processedAt.toISOString(), note: null }]
        : []),
    ];
    return {
      id: refund.id,
      orderId: refund.orderId,
      orderNumber: order.orderNumber,
      amount: refund.amount,
      status: refund.status,
      reason: refund.reason,
      processedAt: refund.processedAt?.toISOString() ?? null,
      createdAt: refund.createdAt.toISOString(),
      timeline,
    };
  }
}
