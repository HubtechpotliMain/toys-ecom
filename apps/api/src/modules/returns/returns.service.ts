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
import { OrderEngineService } from '../orders/order-engine/order-engine.service';
import { OrderNotificationService } from '../notifications/order-notification.service';
import { SettingsService } from '../settings/settings.service';
import { StockMovementService } from '../wms/stock-movement/stock-movement.service';
import { WarehouseAllocationService } from '../fulfillment/allocation/warehouse-allocation.service';
import { RefundEngineService } from './refund-engine.service';
import { canTransitionReturn, type QcDisposition } from './return-workflow';
import { parseMoney } from '@repo/utils';
import { AnalyticsEventPublisher } from '../analytics/events/analytics-event.publisher';

const DEFAULT_RETURN_WINDOW_DAYS = 7;

@Injectable()
export class ReturnsService {
  constructor(
    private readonly repo: ReturnsRepository,
    private readonly orders: OrdersRepository,
    private readonly orderEngine: OrderEngineService,
    private readonly notifications: OrderNotificationService,
    private readonly settings: SettingsService,
    private readonly stockMovement: StockMovementService,
    private readonly allocation: WarehouseAllocationService,
    private readonly refundEngine: RefundEngineService,
    private readonly analyticsEvents: AnalyticsEventPublisher,
  ) {}

  private async returnWindowDays(): Promise<number> {
    try {
      const settings = (await this.settings.getPublicSettings()) as Record<string, unknown>;
      const val = settings.return_window_days;
      if (typeof val === 'number') return val;
      if (typeof val === 'string') return parseInt(val, 10) || DEFAULT_RETURN_WINDOW_DAYS;
    } catch {
      // default
    }
    return DEFAULT_RETURN_WINDOW_DAYS;
  }

  private deliveryDate(order: { status: string; updatedAt: Date; metadata?: unknown }) {
    const meta = (order.metadata ?? {}) as { deliveredAt?: string };
    if (meta.deliveredAt) return new Date(meta.deliveredAt);
    if (order.status === 'delivered' || order.status === 'completed') return order.updatedAt;
    return null;
  }

  private appendStatusLog(
    meta: Record<string, unknown>,
    status: string,
    note?: string,
  ) {
    const statusLog = [
      ...((meta.statusLog as Array<{ status: string; at: string; note?: string }>) ?? []),
      { status, at: new Date().toISOString(), note },
    ];
    return { ...meta, statusLog };
  }

  private async transitionReturn(
    id: string,
    toStatus: string,
    opts: { adminId?: string; notes?: string; patch?: Record<string, unknown> } = {},
  ) {
    const [ret] = await this.repo.findById(id);
    if (!ret) throw new NotFoundException('Return not found');
    if (!canTransitionReturn(ret.status, toStatus)) {
      throw new BadRequestException(`Cannot transition return from "${ret.status}" to "${toStatus}"`);
    }
    const meta = this.appendStatusLog(
      (ret.metadata ?? {}) as Record<string, unknown>,
      toStatus,
      opts.notes,
    );
    const [updated] = await this.repo.updateReturn(id, {
      status: toStatus,
      metadata: meta,
      ...(opts.patch ?? {}),
    });
    return updated!;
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

    const eligibleStatus = ['delivered', 'shipped', 'out_for_delivery', 'completed', 'partially_returned'].includes(
      order.status,
    );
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

    const [order] = await this.orders.findById(input.orderId);
    const statusLog = [{ status: 'requested' as const, at: new Date().toISOString() }];
    const returnNumber = `RET-${Date.now().toString(36).toUpperCase()}`;

    let warehouseId = order?.warehouseId ?? null;
    try {
      if (!warehouseId) {
        const alloc = await this.allocation.allocateForOrder(input.orderId);
        warehouseId = alloc.warehouseId;
      }
    } catch {
      // optional
    }

    const [ret] = await this.repo.create({
      orderId: input.orderId,
      userId,
      warehouseId,
      returnNumber,
      returnType: input.returnType ?? 'return',
      status: 'requested',
      reason: input.reason,
      notes: input.notes ?? null,
      metadata: { imageUrls: input.imageUrls ?? [], statusLog },
    });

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
    this.analyticsEvents.emit({
      eventName: 'return.requested',
      userId,
      sourceModule: 'orders',
      properties: {
        returnId: ret!.id,
        orderId: input.orderId,
        orderNumber: order!.orderNumber,
        reason: input.reason,
        productId: input.items[0] ? undefined : undefined,
      },
    });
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

  async getDetail(id: string, userId?: string): Promise<ReturnDetail & Record<string, unknown>> {
    const [ret] = await this.repo.findById(id);
    if (!ret) throw new NotFoundException('Return not found');
    if (userId && ret.userId !== userId) throw new NotFoundException('Return not found');
    const [order] = await this.orders.findById(ret.orderId);
    const items = await this.repo.getItems(id);
    const [refund] = await this.repo.findRefundByReturn(id);
    const exchangeRows = await this.repo.listExchangesByReturn(id);
    const [creditNote] = refund ? await this.repo.findCreditNoteByRefund(refund.id) : [null];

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
      returnNumber: ret.returnNumber,
      returnType: ret.returnType as ReturnDetail['returnType'],
      warehouseId: ret.warehouseId,
      qcNotes: ret.qcNotes,
      items: items.map(({ item, orderItem }) => ({
        id: item.id,
        orderItemId: item.orderItemId,
        productName: orderItem.productName,
        quantity: item.quantity,
        reason: item.reason,
        qcDisposition: item.qcDisposition,
        qcNotes: item.qcNotes,
        restocked: item.restocked,
        unitPrice: orderItem.unitPrice,
        variantSku: orderItem.variantSku,
      })),
      refund: refund
        ? {
            id: refund.id,
            amount: refund.amount,
            status: refund.status,
            processedAt: refund.processedAt?.toISOString() ?? null,
            refundNumber: refund.refundNumber,
            refundMethod: refund.refundMethod,
          }
        : null,
      creditNote: creditNote
        ? {
            id: creditNote.id,
            creditNoteNumber: creditNote.creditNoteNumber,
            amount: creditNote.amount,
            pdfUrl: creditNote.pdfUrl,
          }
        : null,
      exchanges: exchangeRows.map((ex) => ({
        id: ex.id,
        originalVariantId: ex.originalVariantId,
        replacementVariantId: ex.replacementVariantId,
        quantity: ex.quantity,
        status: ex.status,
        notes: ex.notes,
      })),
      statusHistory,
      allowedTransitions: ([...(await import('./return-workflow')).RETURN_TRANSITIONS[ret.status] ?? []]) as ReturnDetail['status'][],
    };
  }

  async cancel(id: string, userId: string) {
    const [ret] = await this.repo.findById(id);
    if (!ret || ret.userId !== userId) throw new NotFoundException('Return not found');
    if (ret.status !== 'requested') throw new BadRequestException('Only requested returns can be cancelled');
    await this.transitionReturn(id, 'cancelled', { notes: 'Cancelled by customer' });
    return { message: 'Return cancelled' };
  }

  // ─── Admin workflow ─────────────────────────────────────────────

  async listAdmin(params: { status?: string; search?: string; page?: number; limit?: number }) {
    const { rows, total, page, limit } = await this.repo.listAdmin(params);
    return {
      items: rows.map((r) => ({
        id: r.ret.id,
        returnNumber: r.ret.returnNumber,
        orderId: r.ret.orderId,
        orderNumber: r.orderNumber,
        status: r.ret.status,
        reason: r.ret.reason,
        returnType: r.ret.returnType,
        customerName:
          [r.customerFirstName, r.customerLastName].filter(Boolean).join(' ') ||
          r.guestEmail ||
          r.customerEmail ||
          'Guest',
        customerEmail: r.customerEmail ?? r.guestEmail ?? '',
        totalAmount: r.totalAmount,
        createdAt: r.ret.createdAt.toISOString(),
      })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async getDashboardSummary() {
    const [summary] = await this.repo.getDashboardSummary();
    return (
      summary ?? {
        requested: 0,
        approved: 0,
        inTransit: 0,
        qcPending: 0,
        refunded: 0,
        pendingRefunds: 0,
      }
    );
  }

  async approve(id: string, adminId: string, notes?: string) {
    const updated = await this.transitionReturn(id, 'approved', {
      adminId,
      notes: notes ?? 'Return approved',
      patch: { reviewedBy: adminId, reviewedAt: new Date() },
    });
    if (updated.userId) {
      const [order] = await this.orders.findById(updated.orderId);
      await this.notifications.sendReturnApproved(updated.userId, order?.orderNumber ?? '');
    }
    return this.getDetail(id);
  }

  async reject(id: string, adminId: string, reason: string) {
    await this.transitionReturn(id, 'rejected', {
      adminId,
      notes: reason,
      patch: { reviewedBy: adminId, reviewedAt: new Date(), rejectionReason: reason },
    });
    return this.getDetail(id);
  }

  async schedulePickup(id: string, adminId: string, pickupAt?: string) {
    await this.transitionReturn(id, 'picked_up', {
      adminId,
      notes: 'Pickup scheduled',
      patch: { pickupScheduledAt: pickupAt ? new Date(pickupAt) : new Date() },
    });
    return this.getDetail(id);
  }

  async markReceived(id: string, adminId: string, notes?: string) {
    await this.transitionReturn(id, 'received', {
      adminId,
      notes: notes ?? 'Return received at warehouse',
      patch: { receivedAt: new Date() },
    });
    return this.getDetail(id);
  }

  async completeQc(
    id: string,
    adminId: string,
    input: {
      items: Array<{ returnItemId: string; disposition: QcDisposition; notes?: string }>;
      qcNotes?: string;
      createExchange?: Array<{ originalVariantId: string; replacementVariantId: string; quantity?: number }>;
    },
  ) {
    const [ret] = await this.repo.findById(id);
    if (!ret) throw new NotFoundException('Return not found');
    if (ret.status !== 'received') {
      throw new BadRequestException('QC can only be completed after warehouse receive');
    }

    const warehouseId =
      ret.warehouseId ?? (await this.allocation.getDefaultWarehouseId());

    let anyRestock = false;
    let anyFail = false;

    for (const line of input.items) {
      const disposition = line.disposition;
      await this.repo.updateReturnItem(line.returnItemId, {
        qcDisposition: disposition,
        qcNotes: line.notes,
      });

      const items = await this.repo.getItems(id);
      const row = items.find((i) => i.item.id === line.returnItemId);
      if (!row) continue;

      if (disposition === 'restock') {
        await this.stockMovement.execute({
          variantId: row.item.variantId,
          warehouseId,
          movementType: 'return',
          bucket: 'available',
          quantity: row.item.quantity,
          referenceType: 'return',
          referenceId: id,
          reason: 'return_restock',
          notes: line.notes ?? 'QC restock',
          createdBy: adminId,
        });
        await this.repo.updateReturnItem(line.returnItemId, { restocked: true });
        await this.repo.incrementOrderItemReturned(row.item.orderItemId, row.item.quantity);
        anyRestock = true;
      } else if (disposition === 'damaged' || disposition === 'discard') {
        await this.stockMovement.execute({
          variantId: row.item.variantId,
          warehouseId,
          movementType: 'damage',
          bucket: 'damaged',
          quantity: row.item.quantity,
          referenceType: 'return',
          referenceId: id,
          reason: disposition,
          notes: line.notes ?? `QC ${disposition}`,
          createdBy: adminId,
        });
        await this.repo.incrementOrderItemReturned(row.item.orderItemId, row.item.quantity);
        anyFail = disposition === 'discard';
      } else if (disposition === 'repair') {
        await this.stockMovement.execute({
          variantId: row.item.variantId,
          warehouseId,
          movementType: 'return',
          bucket: 'blocked',
          quantity: row.item.quantity,
          referenceType: 'return',
          referenceId: id,
          reason: 'repair',
          notes: line.notes ?? 'Held for repair',
          createdBy: adminId,
        });
        await this.repo.incrementOrderItemReturned(row.item.orderItemId, row.item.quantity);
      }
    }

    if (input.createExchange?.length) {
      for (const ex of input.createExchange) {
        await this.repo.createExchange({
          returnId: id,
          originalVariantId: ex.originalVariantId,
          replacementVariantId: ex.replacementVariantId,
          quantity: ex.quantity ?? 1,
          status: 'pending',
        });
      }
      await this.transitionReturn(id, 'exchange_pending', {
        adminId,
        notes: input.qcNotes ?? 'Exchange pending',
        patch: { qcCompletedAt: new Date(), qcNotes: input.qcNotes, warehouseId },
      });
    } else {
      const toStatus = anyFail && !anyRestock ? 'qc_failed' : 'qc_passed';
      await this.transitionReturn(id, toStatus, {
        adminId,
        notes: input.qcNotes ?? `QC ${toStatus}`,
        patch: { qcCompletedAt: new Date(), qcNotes: input.qcNotes, warehouseId },
      });
    }

    const orderItemsList = await this.orders.getItems(ret.orderId);
    const allReturned = orderItemsList.every((oi) => (oi.returnedQuantity ?? 0) >= oi.quantity);
    await this.orderEngine.transition({
      orderId: ret.orderId,
      toStatus: 'partially_returned',
      fulfillmentStatus: 'returned',
      actorType: 'admin',
      actorId: adminId,
      eventType: 'fulfillment',
      notes: `Return ${ret.returnNumber ?? id} QC completed — awaiting refund`,
      metadata: { returnId: id, allReturned },
      force: true,
    });

    return this.getDetail(id);
  }

  async processReturnRefund(
    id: string,
    adminId: string,
    input: { amount?: number; refundMethod?: 'original' | 'wallet' | 'manual'; reason?: string } = {},
  ) {
    const [ret] = await this.repo.findById(id);
    if (!ret) throw new NotFoundException('Return not found');
    if (!['qc_passed', 'qc_failed', 'exchange_pending'].includes(ret.status)) {
      throw new BadRequestException('Refund requires completed QC');
    }

    const items = await this.repo.getItems(id);
    let computed = 0;
    for (const { item, orderItem } of items) {
      computed += parseMoney(orderItem.unitPrice) * item.quantity;
    }

    const result = await this.refundEngine.processRefund({
      orderId: ret.orderId,
      returnId: id,
      amount: input.amount ?? computed,
      refundMethod: input.refundMethod,
      reason: input.reason ?? ret.reason,
      adminId,
    });

    return { ...result, return: await this.getDetail(id) };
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

  async listRefundsAdmin(page = 1, limit = 50) {
    const offset = (page - 1) * limit;
    const rows = await this.repo.listRefundsAdmin(limit, offset);
    return rows.map(({ refund, order }) => ({
      id: refund.id,
      refundNumber: refund.refundNumber,
      orderId: refund.orderId,
      orderNumber: order.orderNumber,
      returnId: refund.returnId,
      amount: refund.amount,
      status: refund.status,
      refundType: refund.refundType,
      refundMethod: refund.refundMethod,
      reason: refund.reason,
      processedAt: refund.processedAt?.toISOString() ?? null,
      createdAt: refund.createdAt.toISOString(),
    }));
  }

  async getRefund(id: string, userId?: string): Promise<RefundDetail & Record<string, unknown>> {
    const [row] = await this.repo.findRefundById(id);
    if (!row) throw new NotFoundException('Refund not found');
    if (userId && row.order.userId !== userId) throw new NotFoundException('Refund not found');
    const { refund, order } = row;
    const [creditNote] = await this.repo.findCreditNoteByRefund(id);
    const timeline = [
      { status: 'pending', at: refund.createdAt.toISOString(), note: refund.reason },
      ...(refund.processedAt
        ? [{ status: refund.status, at: refund.processedAt.toISOString(), note: null as string | null }]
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
      refundNumber: refund.refundNumber,
      refundMethod: refund.refundMethod,
      refundType: refund.refundType,
      creditNote: creditNote
        ? {
            id: creditNote.id,
            creditNoteNumber: creditNote.creditNoteNumber,
            pdfUrl: creditNote.pdfUrl,
            amount: creditNote.amount,
          }
        : null,
    };
  }
}
