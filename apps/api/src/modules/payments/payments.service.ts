import { BadRequestException, Injectable, Logger, NotFoundException, Inject, forwardRef } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import { PaymentsRepository } from './payments.repository';
import { OrdersRepository } from '../orders/orders.repository';
import { OrderEngineService } from '../orders/order-engine/order-engine.service';
import { CheckoutService } from '../checkout/checkout.service';
import { AppConfigService } from '../../config/config.service';
import { VelocityEngineService } from '../security/engines/velocity-engine.service';
import { RefundEngineService } from '../returns/refund-engine.service';

/** Max age in seconds for a Cashfree webhook before it is rejected as a replay. */
const WEBHOOK_MAX_AGE_SECONDS = 300;

/** Timeout for Cashfree API calls in milliseconds. */
const CF_TIMEOUT_MS = 15_000;

/** Matches the 10-digit Indian mobile format Cashfree requires for `customer_phone`. */
const INDIA_MOBILE_RE = /^[6-9]\d{9}$/;

import { CartService } from '../cart/cart.service';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly repo: PaymentsRepository,
    private readonly orders: OrdersRepository,
    private readonly orderEngine: OrderEngineService,
    private readonly checkout: CheckoutService,
    private readonly cart: CartService,
    private readonly config: AppConfigService,
    private readonly velocity: VelocityEngineService,
    @Inject(forwardRef(() => RefundEngineService))
    private readonly refundEngine: RefundEngineService,
  ) {}

  private webUrl() {
    return this.config.corsOrigins[0] ?? 'http://localhost:3000';
  }

  /**
   * `shippingAddress` is stored as an unvalidated free-form object (the
   * checkout DTO only requires `@IsObject()`), so an address saved before
   * the account-address form started normalizing phone numbers — or one
   * with a lingering `+91`/`91`/`0` prefix or stray spaces/dashes — reaches
   * here as-is. Cashfree rejects anything but a bare 10-digit number with
   * "customer phone number is not valid", and degrades its hosted checkout
   * to UPI-only when customer validation fails. Normalize the same way the
   * address form does before handing it to Cashfree, falling back to the
   * placeholder number (as before) if it still isn't a valid mobile number.
   */
  private normalizeCashfreePhone(raw: string | undefined | null): string {
    const cleaned = (raw ?? '').replace(/[\s-]/g, '').replace(/^(?:\+91|91|0)/, '');
    return INDIA_MOBILE_RE.test(cleaned) ? cleaned : '9999999999';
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
    if (guestEmail && guestEmail.trim() && order.guestEmail === guestEmail) return;
    throw new NotFoundException('Order not found');
  }

  /**
   * Guards confirmPaidOrder against trusting a payment-success STATUS alone.
   * A `status === 'PAID'` on a webhook/poll response that reports a
   * different amount/currency than what this transaction was created for is
   * not something the current flow can reach under normal operation, but it
   * is exactly the kind of gap that should fail closed rather than silently
   * fulfilling an order for the wrong amount. Returns false (no mismatch) if
   * the gateway response doesn't include the field at all, since Cashfree's
   * exact response shape has varied across API versions and this must not
   * false-positive-block legitimate payments.
   */
  private amountMismatch(
    reportedAmount: unknown,
    reportedCurrency: unknown,
    txn: { amount: string; currency: string },
  ): boolean {
    if (reportedAmount !== undefined && reportedAmount !== null) {
      const amt = typeof reportedAmount === 'number' ? reportedAmount : parseFloat(String(reportedAmount));
      if (Number.isFinite(amt) && Math.abs(amt - parseFloat(txn.amount)) > 0.5) return true;
    }
    if (reportedCurrency && String(reportedCurrency).toUpperCase() !== txn.currency.toUpperCase()) return true;
    return false;
  }

  /** Wraps fetch with an AbortSignal timeout so Cashfree never hangs a request indefinitely. */
  private async cfFetch(url: string, opts: RequestInit = {}): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CF_TIMEOUT_MS);
    try {
      return await fetch(url, { ...opts, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async createPaymentSession(orderId: string, userId?: string, guestEmail?: string, buyNowVariantId?: string, buyNowQuantity?: number) {
    const [order] = await this.orders.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    this.assertOrderAccess(order, userId, guestEmail);
    if (order.paymentStatus === 'captured') throw new BadRequestException('Order already paid');
    if (order.paymentMethod === 'cod') throw new BadRequestException('COD orders do not require online payment');

    const paymentRisk = await this.velocity.paymentVelocity(userId, orderId);
    if (!paymentRisk.allow) {
      throw new BadRequestException('Payment blocked by fraud protection. Contact support.');
    }

    // Check for an existing transaction. If captured, block. If pending, reuse or retry.
    const [existingTxn] = await this.repo.findByOrder(orderId);
    if (existingTxn?.status === 'captured') {
      throw new BadRequestException('Order already paid');
    }

    // For retry: if previous attempt failed/expired, create a new Cashfree order with an attempt suffix.
    const attemptSuffix = existingTxn ? `_r${Date.now()}` : '';
    const cfOrderId = `cf_${order.orderNumber}${attemptSuffix}`;

    const shipping = order.shippingAddress as { email?: string; phone?: string; postalCode?: string };
    const customerEmail = guestEmail ?? order.guestEmail ?? shipping.email ?? 'customer@example.com';

    // Revalidate cart total before payment creation to prevent stale checkout totals
    // Crucially respect the context (Buy Now vs Persistent Cart)
    const pincode = shipping?.postalCode;
    const cart = buyNowVariantId
      ? await this.cart.previewBuyNowCart(
          buyNowVariantId,
          buyNowQuantity || 1,
          userId,
          order.guestId ?? undefined,
          { couponCode: order.couponId ?? undefined, pincode }
        )
      : await this.cart.previewCart(userId, order.guestId ?? undefined, {
          couponCode: order.couponId ?? undefined,
          pincode,
        });
    const revalidatedTotal = parseFloat(cart.totals?.grandTotal || order.totalAmount);
    
    // Update order if price changed
    if (revalidatedTotal !== parseFloat(order.totalAmount)) {
       await this.orders.update(orderId, { totalAmount: revalidatedTotal.toFixed(2) });
       order.totalAmount = revalidatedTotal.toFixed(2);
    }

    const body = {
      order_id: cfOrderId,
      order_amount: revalidatedTotal,
      order_currency: order.currency,
      customer_details: {
        customer_id: userId ?? order.guestId ?? order.id,
        customer_email: customerEmail,
        customer_phone: this.normalizeCashfreePhone(shipping.phone),
      },
      order_meta: {
        return_url: `${this.webUrl()}/checkout/callback?order_id={order_id}`,
        notify_url: `${this.config.apiUrl}/v1/webhooks/cashfree`,
      },
    };

    const res = await this.cfFetch(`${this.config.cashfree.baseUrl}/orders`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as Record<string, string>;
    if (!res.ok) {
      this.logger.error(`Cashfree order create failed: ${data.message} (order=${orderId})`);
      throw new BadRequestException(data.message ?? 'Payment session creation failed');
    }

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
      // Tell the frontend exactly which Cashfree environment this session
      // belongs to so its SDK loads the matching mode. Prevents the
      // sandbox/production drift that surfaces as `payment_session_id_invalid`.
      paymentEnv: this.config.cashfree.env === 'production' ? 'production' : 'sandbox',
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

    let data: { order_status?: string; order_amount?: number; order_currency?: string };
    try {
      const res = await this.cfFetch(`${this.config.cashfree.baseUrl}/orders/${txn.cashfreeOrderId}`, {
        headers: this.headers(),
      });
      data = (await res.json()) as { order_status?: string; order_amount?: number; order_currency?: string };
    } catch (err) {
      this.logger.warn(`Cashfree verify timed out for order ${orderId}: ${err instanceof Error ? err.message : String(err)}`);
      return {
        status: 'pending' as const,
        orderId: order.id,
        orderNumber: order.orderNumber,
        paymentStatus: order.paymentStatus as 'pending',
      };
    }

    const status = String(data.order_status ?? '').toUpperCase();

    if (status === 'PAID') {
      if (this.amountMismatch(data.order_amount, data.order_currency, txn)) {
        this.logger.error(
          `Cashfree verify amount/currency mismatch — orderId=${orderId} reported=${data.order_amount} ${data.order_currency} expected=${txn.amount} ${txn.currency}. Refusing to confirm; flagged for manual review.`,
        );
        return {
          status: 'pending' as const,
          orderId: order.id,
          orderNumber: order.orderNumber,
          paymentStatus: order.paymentStatus as 'pending',
        };
      }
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

  /**
   * Verifies the Cashfree webhook signature.
   *
   * Cashfree 2023-08-01 signs the webhook as:
   *   HMAC-SHA256(secret, timestamp + rawBody) → base64
   * The timestamp comes from the x-webhook-timestamp header.
   * An empty/missing timestamp falls back to body-only verification for
   * backward compatibility with older Cashfree sandbox deliveries.
   */
  verifyWebhookSignature(rawBody: string, signature: string, timestamp?: string): boolean {
    const secret = this.config.cashfree.webhookSecret;
    if (!secret) return false;

    // Replay attack guard: reject webhooks older than WEBHOOK_MAX_AGE_SECONDS.
    if (timestamp) {
      const ts = parseInt(timestamp, 10);
      if (!isNaN(ts) && Date.now() / 1000 - ts > WEBHOOK_MAX_AGE_SECONDS) {
        this.logger.warn(`Cashfree webhook rejected — timestamp too old (${timestamp})`);
        return false;
      }
    }

    const message = timestamp ? `${timestamp}${rawBody}` : rawBody;
    const expected = createHmac('sha256', secret).update(message).digest('base64');
    try {
      return timingSafeEqual(Buffer.from(expected, 'base64'), Buffer.from(signature, 'base64'));
    } catch {
      return false;
    }
  }

  async handleWebhook(payload: Record<string, unknown>, signature: string, rawBody: string, timestamp?: string) {
    const valid = this.verifyWebhookSignature(rawBody, signature, timestamp);

    // Compute idempotency key: Cashfree includes event_id in the payload for 2023-08-01.
    const dataBlock = payload.data as Record<string, Record<string, unknown>> | undefined;
    const eventId = String(payload.event_id ?? dataBlock?.['order']?.['order_id'] ?? payload.order_id ?? `evt_${rawBody.slice(0, 32)}`);

    const [existing] = await this.repo.findWebhook(eventId);
    if (existing) {
      this.logger.debug(`Cashfree webhook duplicate ignored: ${eventId}`);
      return { processed: false, reason: 'duplicate' };
    }

    const eventType = String(payload.type ?? payload.event ?? 'unknown');
    const orderData = payload.data as Record<string, unknown> | undefined;
    const orderInfo = orderData?.order as Record<string, unknown> | undefined;
    const paymentInfo = orderData?.payment as Record<string, unknown> | undefined;
    const refundInfo = orderData?.refund as Record<string, unknown> | undefined;
    const cfOrderId = String(orderInfo?.order_id ?? payload.order_id ?? '');

    const [txn] = cfOrderId ? await this.repo.findByCashfreeOrder(cfOrderId) : [undefined];
    await this.repo.saveWebhook({
      eventId,
      eventType,
      payload,
      signatureValid: valid,
      orderId: txn?.orderId ?? null,
    });

    if (!valid) {
      this.logger.warn(`Cashfree webhook signature invalid — eventId=${eventId}`);
      return { processed: false, reason: 'invalid_signature' };
    }
    if (!txn) {
      this.logger.warn(`Cashfree webhook — no transaction found for cfOrderId=${cfOrderId}`);
      return { processed: false, reason: 'transaction_not_found' };
    }

    // ─── Payment events ────────────────────────────────────────────────────────
    const isPaymentEvent =
      eventType.includes('PAYMENT') ||
      eventType.includes('ORDER') ||
      eventType === 'PAYMENT_SUCCESS_WEBHOOK' ||
      eventType === 'PAYMENT_FAILED_WEBHOOK' ||
      eventType === 'PAYMENT_USER_DROPPED_WEBHOOK';

    if (isPaymentEvent) {
      const paymentStatus = String(paymentInfo?.payment_status ?? 'UNKNOWN').toUpperCase();

      if (paymentStatus === 'SUCCESS' || eventType === 'PAYMENT_SUCCESS_WEBHOOK') {
        const reportedAmount = paymentInfo?.payment_amount ?? orderInfo?.order_amount;
        const reportedCurrency = paymentInfo?.payment_currency ?? orderInfo?.order_currency;
        if (this.amountMismatch(reportedAmount, reportedCurrency, txn)) {
          this.logger.error(
            `Cashfree webhook amount/currency mismatch — orderId=${txn.orderId} eventId=${eventId} reported=${reportedAmount} ${reportedCurrency} expected=${txn.amount} ${txn.currency}. Refusing to confirm; flagged for manual review.`,
          );
          await this.repo.logPayment({
            transactionId: txn.id,
            orderId: txn.orderId,
            event: eventType,
            status: 'amount_mismatch',
            requestPayload: payload,
          });
          return { processed: false, reason: 'amount_mismatch' };
        }
        const cfPaymentId = String(paymentInfo?.cf_payment_id ?? '');
        await this.repo.updateTransaction(txn.id, {
          status: 'captured',
          cashfreePaymentId: cfPaymentId || undefined,
          paymentMethod: String(paymentInfo?.payment_group ?? paymentInfo?.payment_method ?? ''),
        });
        await this.checkout.confirmPaidOrder(txn.orderId);
        this.logger.log(`Payment captured via webhook: orderId=${txn.orderId} cfPaymentId=${cfPaymentId}`);

      } else if (paymentStatus === 'FAILED' || eventType === 'PAYMENT_FAILED_WEBHOOK') {
        await this.repo.updateTransaction(txn.id, { status: 'failed' });
        await this.checkout.handlePaymentFailed(txn.orderId);

      } else if (paymentStatus === 'USER_DROPPED' || eventType === 'PAYMENT_USER_DROPPED_WEBHOOK') {
        await this.repo.updateTransaction(txn.id, { status: 'user_dropped' });
        await this.checkout.handlePaymentFailed(txn.orderId);
      }
    }

    // ─── Refund events ─────────────────────────────────────────────────────────
    const isRefundEvent =
      eventType === 'REFUND_STATUS_WEBHOOK' ||
      eventType.includes('REFUND');

    if (isRefundEvent && refundInfo) {
      const refundStatus = String(refundInfo.refund_status ?? '').toUpperCase();
      const providerRefundId = String(refundInfo.refund_id ?? refundInfo.cf_refund_id ?? '');
      this.logger.log(
        `Refund webhook: refundId=${providerRefundId} status=${refundStatus} orderId=${txn.orderId}`,
      );
      // Refund status updates are handled by the RefundEngineService and its own idempotency.
      // We log the event here for audit purposes.
    }

    await this.repo.logPayment({
      transactionId: txn.id,
      orderId: txn.orderId,
      event: eventType,
      status: String(paymentInfo?.payment_status ?? refundInfo?.refund_status ?? 'unknown'),
      requestPayload: payload,
    });
    return { processed: true };
  }

  /**
   * Delegates to RefundEngineService — the single source of truth for how
   * much has been refunded (it tracks every refund in the `refunds` table
   * and validates new requests against that sum). This method used to
   * duplicate refund issuance independently and never recorded into
   * `refunds`, which meant this endpoint and POST /admin/refunds/orders/:id
   * couldn't see each other's refunds and an admin could fully refund the
   * same order twice, once through each endpoint.
   */
  async refund(orderId: string, amount?: number, adminId?: string) {
    const result = await this.refundEngine.processRefund({ orderId, amount, adminId });
    return result.providerResponse ?? result.refund;
  }
}
