import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { sql } from 'drizzle-orm';
import { createDatabase, withTransaction } from '@repo/database';
import { ReturnsRepository } from './returns.repository';
import { OrdersRepository } from '../orders/orders.repository';
import { OrderEngineService } from '../orders/order-engine/order-engine.service';
import { PaymentsRepository } from '../payments/payments.repository';
import { InvoicesRepository } from '../invoices/invoices.repository';
import { AppConfigService } from '../../config/config.service';
import { SettingsService } from '../settings/settings.service';
import { OrderNotificationService } from '../notifications/order-notification.service';
import { parseMoney } from '@repo/utils';
import { snapshotBusinessIdentity } from '@repo/types';
import { sellerForInvoice } from '../invoices/invoice.service';
import { AnalyticsEventPublisher } from '../analytics/events/analytics-event.publisher';
import { DRIZZLE } from '../../common/constants';
import { MediaStorageService } from '../media/media-storage.service';

export interface ProcessRefundInput {
  orderId: string;
  returnId?: string;
  amount?: number;
  refundMethod?: 'original' | 'wallet' | 'manual';
  reason?: string;
  adminId?: string;
  skipProvider?: boolean;
}

@Injectable()
export class RefundEngineService {
  private readonly logger = new Logger(RefundEngineService.name);

  constructor(
    private readonly repo: ReturnsRepository,
    private readonly orders: OrdersRepository,
    private readonly orderEngine: OrderEngineService,
    private readonly payments: PaymentsRepository,
    private readonly invoices: InvoicesRepository,
    private readonly config: AppConfigService,
    private readonly settings: SettingsService,
    private readonly notifications: OrderNotificationService,
    private readonly analyticsEvents: AnalyticsEventPublisher,
    private readonly storage: MediaStorageService,
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
  ) {}

  private headers() {
    const { appId, secretKey } = this.config.cashfree;
    if (!appId || !secretKey) throw new BadRequestException('Cashfree not configured');
    return {
      'Content-Type': 'application/json',
      'x-client-id': appId,
      'x-client-secret': secretKey,
      'x-api-version': '2023-08-01',
    };
  }

  async processRefund(input: ProcessRefundInput) {
    const [order] = await this.orders.findById(input.orderId);
    if (!order) throw new NotFoundException('Order not found');

    const [txn] = await this.payments.findByOrder(input.orderId);
    const orderTotal = parseMoney(order.totalAmount);

    // The "how much is already refunded?" read and the "reserve this refund
    // amount" insert must be atomic w.r.t. other concurrent refund requests
    // for the SAME order — otherwise two admins (or one admin double-
    // clicking) can both read "nothing refunded yet" before either row
    // exists, and both proceed to refund the full order amount. A Postgres
    // advisory lock keyed by the order id serializes concurrent calls here;
    // it's scoped to this short transaction (read + insert only), not held
    // across the slow external Cashfree call below.
    const { refundAmount, isPartial, refund, refundNumber, alreadyRefunded } = await withTransaction(this.drizzle.db, async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${input.orderId}))`);

      const [sumRow] = await this.repo.sumRefundedForOrder(input.orderId, tx);
      const alreadyRefunded = parseMoney(sumRow?.total ?? '0');
      const remaining = Math.max(0, orderTotal - alreadyRefunded);
      const amount = input.amount ?? remaining;

      if (amount <= 0) throw new BadRequestException('Nothing left to refund');
      if (amount > remaining + 0.01) {
        throw new BadRequestException(`Refund amount exceeds remaining ₹${remaining.toFixed(2)}`);
      }

      const partial = amount < orderTotal - 0.01 || alreadyRefunded > 0;
      const [countRow] = await this.repo.countRefunds();
      const number = `RFN-${String((countRow?.count ?? 0) + 1).padStart(6, '0')}`;

      const [created] = await this.repo.createRefund(
        {
          orderId: input.orderId,
          returnId: input.returnId,
          paymentId: txn?.id,
          refundNumber: number,
          amount: amount.toFixed(2),
          refundType: partial ? 'partial' : 'full',
          refundMethod: input.refundMethod ?? (order.paymentMethod === 'cod' ? 'manual' : 'original'),
          reason: input.reason ?? 'Customer refund',
          status: 'pending',
          createdBy: input.adminId,
        },
        tx,
      );

      return { refundAmount: amount, isPartial: partial, refund: created, refundNumber: number, alreadyRefunded };
    });

    const refundMethod = input.refundMethod ?? (order.paymentMethod === 'cod' ? 'manual' : 'original');

    let providerRefundId: string | undefined;
    let providerResponse: unknown = null;

    if (refundMethod === 'original' && txn?.cashfreeOrderId && !input.skipProvider) {
      const body = {
        refund_amount: refundAmount,
        refund_id: refundNumber,
        refund_note: input.reason ?? 'Customer refund',
      };
      const res = await fetch(
        `${this.config.cashfree.baseUrl}/orders/${txn.cashfreeOrderId}/refunds`,
        { method: 'POST', headers: this.headers(), body: JSON.stringify(body) },
      );
      const data = await res.json();
      if (!res.ok) {
        await this.repo.updateRefund(refund!.id, { status: 'failed' });
        throw new BadRequestException((data as { message?: string }).message ?? 'Refund failed');
      }
      providerResponse = data;
      providerRefundId = String(
        (data as { refund_id?: string; cf_refund_id?: string }).refund_id ??
          (data as { cf_refund_id?: string }).cf_refund_id ??
          refundNumber,
      );
      if (!isPartial) {
        await this.payments.updateTransaction(txn.id, { status: 'refunded' });
      }
    } else if (refundMethod === 'wallet') {
      // Wallet ledger is Phase 9.4+; mark as processed with wallet method for architecture readiness
      providerRefundId = `wallet_${refundNumber}`;
    } else {
      providerRefundId = `manual_${refundNumber}`;
    }

    await this.repo.updateRefund(refund!.id, {
      status: 'processed',
      providerRefundId,
      processedAt: new Date(),
    });

    this.analyticsEvents.emit({
      eventName: 'refund.issued',
      userId: order.userId,
      sourceModule: 'orders',
      properties: {
        refundId: refund!.id,
        orderId: input.orderId,
        amount: refundAmount,
        returnId: input.returnId,
        refundMethod,
      },
    });

    if (input.returnId) {
      const items = await this.repo.getItems(input.returnId);
      for (const { item } of items) {
        await this.repo.incrementOrderItemRefunded(item.orderItemId, item.quantity);
      }
      await this.repo.updateReturn(input.returnId, { status: 'refunded' });
    }

    const newTotalRefunded = alreadyRefunded + refundAmount;
    const toStatus =
      newTotalRefunded >= orderTotal - 0.01 ? 'refunded' : 'partially_refunded';

    await this.orderEngine.transition({
      orderId: input.orderId,
      toStatus,
      paymentStatus: toStatus === 'refunded' ? 'refunded' : order.paymentStatus === 'captured' ? 'captured' : 'refunded',
      actorType: 'admin',
      actorId: input.adminId,
      eventType: 'payment',
      notes: `Refund ${refundNumber}: ₹${refundAmount.toFixed(2)} via ${refundMethod}`,
      metadata: { refundId: refund!.id, refundAmount, refundMethod, isPartial },
      force: true,
    });

    const creditNote = await this.issueCreditNote({
      orderId: input.orderId,
      refundId: refund!.id,
      amount: refundAmount,
      reason: input.reason,
      adminId: input.adminId,
    });

    if (order.userId) {
      await this.notifications.sendRefundProcessed(
        order.userId,
        order.orderNumber,
        refundAmount.toFixed(2),
      );
    }

    return {
      refund: { ...refund!, status: 'processed', providerRefundId, processedAt: new Date() },
      creditNote,
      providerResponse,
    };
  }

  async issueCreditNote(input: {
    orderId: string;
    refundId: string;
    amount: number;
    reason?: string;
    adminId?: string;
  }) {
    const [existing] = await this.repo.findCreditNoteByRefund(input.refundId);
    if (existing) return existing;

    const [order] = await this.orders.findById(input.orderId);
    if (!order) throw new NotFoundException('Order not found');
    const [invoice] = await this.invoices.findByOrder(input.orderId);
    // A credit note corrects a specific invoice, so it is issued by that
    // invoice's supplier — the identity snapshotted when the invoice was issued —
    // even if the business identity has changed since. Only an order with no
    // invoice at all falls back to the current identity.
    const seller = invoice ? sellerForInvoice(invoice) : snapshotBusinessIdentity();
    const [countRow] = await this.repo.countCreditNotes();
    const creditNoteNumber = `CN-${String((countRow?.count ?? 0) + 1).padStart(6, '0')}`;

    const taxRatio = parseMoney(order.totalAmount) > 0 ? parseMoney(order.taxAmount) / parseMoney(order.totalAmount) : 0;
    const taxAmount = Number((input.amount * taxRatio).toFixed(2));

    // Rendered in memory and stored in R2. Railway's filesystem is ephemeral,
    // so the previous local-disk write meant every credit note disappeared on
    // the next redeploy while the DB row still pointed at the vanished path.
    const pdf = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      doc.fontSize(20).text(seller.legalName, { align: 'center' });
      doc.fontSize(10).text(`Brand: ${seller.brandName}`, { align: 'center' });
      doc.text(seller.registeredAddress, { align: 'center' });
      doc.text(`GSTIN: ${seller.gstin}`, { align: 'center' });
      doc.moveDown();
      doc.fontSize(14).text('CREDIT NOTE', { align: 'center' });
      doc.moveDown();
      doc.fontSize(12).text(`Credit Note: ${creditNoteNumber}`);
      doc.text(`Order: ${order.orderNumber}`);
      if (invoice) doc.text(`Against Invoice: ${invoice.invoiceNumber}`);
      doc.text(`Date: ${new Date().toLocaleDateString('en-IN')}`);
      doc.moveDown();
      const addr = order.billingAddress as Record<string, string>;
      doc.text(`Bill To: ${addr.fullName ?? ''}`);
      doc.text(`${addr.line1 ?? ''}, ${addr.city ?? ''}, ${addr.state ?? ''} ${addr.postalCode ?? ''}`);
      doc.moveDown();
      doc.text(`Reason: ${input.reason ?? 'Refund'}`);
      doc.text(`Tax: ₹${taxAmount.toFixed(2)}`);
      doc.fontSize(14).text(`Credit Amount: ₹${input.amount.toFixed(2)}`, { underline: true });
      doc.end();
    });

    const key = `credit-notes/${creditNoteNumber}.pdf`;
    let pdfUrl = `/uploads/credit-notes/${creditNoteNumber}.pdf`;
    if (this.storage.isConfigured) {
      await this.storage.uploadBuffer(key, pdf, 'application/pdf');
      pdfUrl = key;
    } else {
      this.logger.warn(
        `R2 not configured — credit note ${creditNoteNumber} was not durably stored. Only safe in development.`,
      );
    }

    const [cn] = await this.repo.createCreditNote({
      orderId: input.orderId,
      refundId: input.refundId,
      invoiceId: invoice?.id,
      creditNoteNumber,
      pdfUrl,
      amount: input.amount.toFixed(2),
      taxAmount: taxAmount.toFixed(2),
      reason: input.reason ?? 'Refund',
      lineItems: [{ description: 'Order refund credit', amount: input.amount.toFixed(2) }],
      billingDetails: order.billingAddress,
      gstin: seller.gstin,
      sellerSnapshot: seller,
      status: 'issued',
      createdBy: input.adminId,
    });

    return cn;
  }
}
