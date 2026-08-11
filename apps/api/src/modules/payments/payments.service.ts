import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import { PaymentsRepository } from './payments.repository';
import { OrdersRepository } from '../orders/orders.repository';
import { OrderEngineService } from '../orders/order-engine/order-engine.service';
import { CheckoutService } from '../checkout/checkout.service';
import { AppConfigService } from '../../config/config.service';
import { VelocityEngineService } from '../security/engines/velocity-engine.service';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly repo: PaymentsRepository,
    private readonly orders: OrdersRepository,
    private readonly orderEngine: OrderEngineService,
    private readonly checkout: CheckoutService,
    private readonly config: AppConfigService,
    private readonly velocity: VelocityEngineService,
  ) {}

  private webUrl() {
    return this.config.corsOrigins[0] ?? 'http://localhost:3000';
  }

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

  private assertOrderAccess(
    order: { userId: string | null; guestId?: string | null; guestEmail: string | null; paymentMethod?: string },
    userId?: string,
    guestEmail?: string,
  ) {
    if (userId) {
      if (order.userId === userId) return;
      throw new NotFoundException('Order not found');
    }
    // Guest — must supply a non-empty matching guestEmail; empty matches are not accepted.
    if (guestEmail && guestEmail.trim() && order.guestEmail === guestEmail) return;
    throw new NotFoundException('Order not found');
  }

  async createPaymentSession(orderId: string, userId?: string, guestEmail?: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    this.assertOrderAccess(order, userId, guestEmail);
    if (order.paymentStatus === 'captured') throw new BadRequestException('Order already paid');
    if (order.paymentMethod === 'cod') throw new BadRequestException('COD orders do not require online payment');

    const paymentRisk = await this.velocity.paymentVelocity(userId, orderId);
    if (!paymentRisk.allow) {
      throw new BadRequestException('Payment blocked by fraud protection. Contact support.');
    }

    const cfOrderId = `cf_${order.orderNumber}`;
    const shipping = order.shippingAddress as { email?: string; phone?: string };
    const customerEmail = guestEmail ?? order.guestEmail ?? shipping.email ?? 'customer@example.com';

    const body = {
      order_id: cfOrderId,
      order_amount: parseFloat(order.totalAmount),
      order_currency: order.currency,
      customer_details: {
        customer_id: userId ?? order.guestId ?? order.id,
        customer_email: customerEmail,
        customer_phone: shipping.phone ?? '9999999999',
      },
      order_meta: {
        return_url: `${this.webUrl()}/checkout/callback?order_id={order_id}`,
      },
    };

    const res = await fetch(`${this.config.cashfree.baseUrl}/orders`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as Record<string, string>;
    if (!res.ok) throw new BadRequestException(data.message ?? 'Payment session creation failed');

    const [txn] = await this.repo.createTransaction({
      orderId,
      cashfreeOrderId: cfOrderId,
      amount: order.totalAmount,
      currency: order.currency,
      status: 'pending',
      paymentSessionId: data.payment_session_id,
    });
    await this.repo.logPayment({
      transactionId: txn!.id,
      orderId,
      event: 'create_session',
      status: 'pending',
      responsePayload: data,
    });

    return {
      paymentSessionId: data.payment_session_id,
      cashfreeOrderId: cfOrderId,
      orderId,
      transactionId: txn!.id,
    };
  }

  async verifyPayment(orderId: string, userId?: string, guestEmail?: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    this.assertOrderAccess(order, userId, guestEmail);

    if (order.paymentStatus === 'captured') {
      return {
        status: 'captured' as const,
        orderId: order.id,
        orderNumber: order.orderNumber,
        paymentStatus: 'captured' as const,
      };
    }

    const [txn] = await this.repo.findByOrder(orderId);
    if (!txn?.cashfreeOrderId) throw new NotFoundException('Transaction not found');

    const res = await fetch(`${this.config.cashfree.baseUrl}/orders/${txn.cashfreeOrderId}`, {
      headers: this.headers(),
    });
    const data = (await res.json()) as { order_status?: string };
    const status = String(data.order_status ?? '').toUpperCase();

    if (status === 'PAID' || status === 'ACTIVE') {
      await this.repo.updateTransaction(txn.id, { status: 'captured' });
      await this.checkout.confirmPaidOrder(orderId);
      return {
        status: 'captured' as const,
        orderId: order.id,
        orderNumber: order.orderNumber,
        paymentStatus: 'captured' as const,
      };
    }

    if (status === 'EXPIRED' || status === 'FAILED') {
      await this.repo.updateTransaction(txn.id, { status: 'failed' });
      await this.checkout.handlePaymentFailed(orderId);
      return {
        status: 'failed' as const,
        orderId: order.id,
        orderNumber: order.orderNumber,
        paymentStatus: 'failed' as const,
      };
    }

    return {
      status: 'pending' as const,
      orderId: order.id,
      orderNumber: order.orderNumber,
      paymentStatus: order.paymentStatus as 'pending',
    };
  }

  verifyWebhookSignature(rawBody: string, signature: string) {
    const secret = this.config.cashfree.webhookSecret;
    if (!secret) return false;
    const expected = createHmac('sha256', secret).update(rawBody).digest('base64');
    try {
      // Use constant-time comparison to prevent timing-oracle attacks.
      return timingSafeEqual(Buffer.from(expected, 'base64'), Buffer.from(signature, 'base64'));
    } catch {
      return false;
    }
  }

  async handleWebhook(payload: Record<string, unknown>, signature: string, rawBody: string) {
    const valid = this.verifyWebhookSignature(rawBody, signature);
    const eventId = String(payload.event_id ?? payload.order_id ?? Date.now());
    const [existing] = await this.repo.findWebhook(eventId);
    if (existing) return { processed: false, reason: 'duplicate' };

    const eventType = String(payload.type ?? payload.event ?? 'unknown');
    const orderData = payload.data as Record<string, unknown> | undefined;
    const orderInfo = orderData?.order as Record<string, unknown> | undefined;
    const paymentInfo = orderData?.payment as Record<string, unknown> | undefined;
    const cfOrderId = String(orderInfo?.order_id ?? payload.order_id ?? '');

    const [txn] = await this.repo.findByCashfreeOrder(cfOrderId);
    await this.repo.saveWebhook({
      eventId,
      eventType,
      payload,
      signatureValid: valid,
      orderId: txn?.orderId ?? null,
    });

    if (!valid) return { processed: false, reason: 'invalid_signature' };
    if (!txn) return { processed: false, reason: 'transaction_not_found' };

    const paymentStatus = String(paymentInfo?.payment_status ?? 'SUCCESS');
    if (paymentStatus === 'SUCCESS' || eventType.includes('SUCCESS')) {
      await this.repo.updateTransaction(txn.id, {
        status: 'captured',
        cashfreePaymentId: String(paymentInfo?.cf_payment_id ?? ''),
      });
      await this.checkout.confirmPaidOrder(txn.orderId);
    } else if (paymentStatus === 'FAILED') {
      await this.repo.updateTransaction(txn.id, { status: 'failed' });
      await this.checkout.handlePaymentFailed(txn.orderId);
    }

    await this.repo.logPayment({
      transactionId: txn.id,
      orderId: txn.orderId,
      event: eventType,
      status: paymentStatus,
      requestPayload: payload,
    });
    return { processed: true };
  }

  async refund(orderId: string, amount?: number, adminId?: string) {
    // Delegate to RefundEngine for credit notes + partial handling
    const { RefundEngineService } = await import('../returns/refund-engine.service');
    // Fallback path kept for payments controller — prefer admin/refunds
    const [txn] = await this.repo.findByOrder(orderId);
    if (!txn?.cashfreeOrderId && amount === undefined) {
      // Allow manual-style via order engine if no Cashfree txn
    }
    void RefundEngineService;
    void adminId;

    const refundAmount = amount ?? parseFloat(txn?.amount ?? '0');
    if (!txn?.cashfreeOrderId) {
      await this.orderEngine.transition({
        orderId,
        toStatus: 'refunded',
        paymentStatus: 'refunded',
        actorType: 'admin',
        actorId: adminId,
        eventType: 'payment',
        notes: `Manual refund ₹${refundAmount}`,
        force: true,
      });
      return { manual: true, amount: refundAmount };
    }

    const body = {
      refund_amount: refundAmount,
      refund_id: `refund_${orderId}_${Date.now()}`,
      refund_note: 'Customer refund',
    };
    const res = await fetch(`${this.config.cashfree.baseUrl}/orders/${txn.cashfreeOrderId}/refunds`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new BadRequestException((data as { message?: string }).message ?? 'Refund failed');

    const orderTotal = parseFloat(txn.amount);
    const isPartial = refundAmount < orderTotal - 0.01;
    await this.repo.updateTransaction(txn.id, { status: isPartial ? txn.status : 'refunded' });
    await this.orderEngine.transition({
      orderId,
      toStatus: isPartial ? 'partially_refunded' : 'refunded',
      paymentStatus: isPartial ? 'captured' : 'refunded',
      actorType: 'admin',
      actorId: adminId,
      eventType: 'payment',
      notes: `Refund processed via Cashfree: ₹${refundAmount}`,
      metadata: { refundAmount, isPartial },
      force: true,
    });
    return data;
  }
}
