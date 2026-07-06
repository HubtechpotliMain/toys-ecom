import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { createHmac } from 'crypto';
import { PaymentsRepository } from './payments.repository';
import { OrdersRepository } from '../orders/orders.repository';
import { AppConfigService } from '../../config/config.service';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly repo: PaymentsRepository,
    private readonly orders: OrdersRepository,
    private readonly config: AppConfigService,
  ) {}

  private headers() {
    const { appId, secretKey } = this.config.cashfree;
    if (!appId || !secretKey) throw new BadRequestException('Cashfree not configured');
    return { 'Content-Type': 'application/json', 'x-client-id': appId, 'x-client-secret': secretKey, 'x-api-version': '2023-08-01' };
  }

  async createPaymentSession(orderId: string, userId: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order || order.userId !== userId) throw new NotFoundException('Order not found');
    if (order.paymentStatus === 'captured') throw new BadRequestException('Order already paid');

    const cfOrderId = `cf_${order.orderNumber}`;
    const body = {
      order_id: cfOrderId, order_amount: parseFloat(order.totalAmount), order_currency: order.currency,
      customer_details: { customer_id: userId, customer_email: (order.shippingAddress as { email?: string }).email ?? 'customer@example.com' },
      order_meta: { return_url: `${this.config.apiUrl}/v1/payments/callback?order_id={order_id}` },
    };

    const res = await fetch(`${this.config.cashfree.baseUrl}/orders`, { method: 'POST', headers: this.headers(), body: JSON.stringify(body) });
    const data = await res.json() as Record<string, string>;
    if (!res.ok) throw new BadRequestException(data.message ?? 'Payment session creation failed');

    const [txn] = await this.repo.createTransaction({
      orderId, cashfreeOrderId: cfOrderId, amount: order.totalAmount, currency: order.currency,
      status: 'pending', paymentSessionId: data.payment_session_id,
    });
    await this.repo.logPayment({ transactionId: txn!.id, orderId, event: 'create_session', status: 'pending', responsePayload: data });

    return { paymentSessionId: data.payment_session_id, orderId: cfOrderId, transactionId: txn!.id };
  }

  verifyWebhookSignature(rawBody: string, signature: string) {
    const secret = this.config.cashfree.webhookSecret;
    if (!secret) return false;
    const expected = createHmac('sha256', secret).update(rawBody).digest('base64');
    return expected === signature;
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

    await this.repo.saveWebhook({ eventId, eventType, payload, signatureValid: valid, orderId: null });

    if (!valid) return { processed: false, reason: 'invalid_signature' };

    const [txn] = await this.repo.findByCashfreeOrder(cfOrderId);
    if (!txn) return { processed: false, reason: 'transaction_not_found' };

    const paymentStatus = String(paymentInfo?.payment_status ?? 'SUCCESS');
    if (paymentStatus === 'SUCCESS' || eventType.includes('SUCCESS')) {
      await this.repo.updateTransaction(txn.id, { status: 'captured', cashfreePaymentId: String(paymentInfo?.cf_payment_id ?? '') });
      await this.orders.update(txn.orderId, { paymentStatus: 'captured', status: 'confirmed' });
    } else if (paymentStatus === 'FAILED') {
      await this.repo.updateTransaction(txn.id, { status: 'failed' });
      await this.orders.update(txn.orderId, { paymentStatus: 'failed' });
    }

    await this.repo.logPayment({ transactionId: txn.id, orderId: txn.orderId, event: eventType, status: paymentStatus, requestPayload: payload });
    return { processed: true };
  }

  async refund(orderId: string, amount?: number) {
    const [txn] = await this.repo.findByOrder(orderId);
    if (!txn?.cashfreeOrderId) throw new NotFoundException('Transaction not found');
    const refundAmount = amount ?? parseFloat(txn.amount);
    const body = { refund_amount: refundAmount, refund_id: `refund_${orderId}_${Date.now()}`, refund_note: 'Customer refund' };
    const res = await fetch(`${this.config.cashfree.baseUrl}/orders/${txn.cashfreeOrderId}/refunds`, { method: 'POST', headers: this.headers(), body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) throw new BadRequestException((data as { message?: string }).message ?? 'Refund failed');
    await this.repo.updateTransaction(txn.id, { status: 'refunded' });
    await this.orders.update(orderId, { paymentStatus: 'refunded', status: 'refunded' });
    return data;
  }
}
