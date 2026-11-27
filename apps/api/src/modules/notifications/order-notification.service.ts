import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { Resend } from 'resend';
import { AppConfigService } from '../../config/config.service';
import { OrdersRepository } from '../orders/orders.repository';
import { NotificationDispatchService, DispatchPayload } from './notification-dispatch.service';
import { renderBrandedEmail } from './email-template';
import { buildShipmentNotification, type ShipmentNotificationKind } from './shipment-status-notification';
import { sendViaResend } from './resend-send';
import { DRIZZLE } from '../../common/constants';
import { createDatabase } from '@repo/database';
import { users } from '@repo/database';

@Injectable()
export class OrderNotificationService {
  private resend: Resend | null = null;

  constructor(
    private readonly config: AppConfigService,
    private readonly orders: OrdersRepository,
    private readonly dispatch: NotificationDispatchService,
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
  ) {
    if (config.resend.apiKey) {
      this.resend = new Resend(config.resend.apiKey);
    }
  }

  private get db() {
    return this.drizzle.db;
  }

  private webUrl() {
    return this.config.webAppUrl;
  }

  private async sendResendDirect(email: string, subject: string, html: string) {
    if (email && this.resend) {
      await sendViaResend(this.resend, {
        from: this.config.resend.fromAddress,
        to: email,
        subject,
        html,
      });
    }
  }

  private async resolveGuestPhone(order: { guestPhone: string | null; shippingAddress: unknown }): Promise<string | null> {
    if (order.guestPhone) return order.guestPhone;
    const addr = order.shippingAddress as { phone?: string } | undefined;
    return addr?.phone ?? null;
  }

  private async resolveCustomerPhone(userId: string | null | undefined): Promise<string | null> {
    if (!userId) return null;
    try {
      const [user] = await this.db.select().from(users).where(eq(users.id, userId)).limit(1);
      return user?.phone ?? null;
    } catch {
      return null;
    }
  }

  async sendOrderConfirmed(orderId: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order) return;
    const userId = order.userId;
    const customerPhone = userId
      ? await this.resolveCustomerPhone(userId)
      : await this.resolveGuestPhone(order);
    const webAppUrl = this.webUrl();
    const html = renderBrandedEmail({
      webAppUrl,
      preheader: `Your order #${order.orderNumber} is confirmed`,
      heading: 'Order confirmed 🎉',
      paragraphs: [
        `Thank you for shopping with Khilona Junction! Your order #${order.orderNumber} has been confirmed and is being prepared.`,
      ],
      cta: { label: 'Track your order', url: `${webAppUrl}/account/orders/${order.id}` },
    });

    const dispatchPayload: Parameters<typeof this.dispatch.dispatch>[0] = {
      userId: userId!,
      title: 'Order confirmed',
      message: `Your order #${order.orderNumber} has been confirmed.`,
      type: 'order_confirmed',
      linkUrl: `/account/orders/${order.id}`,
      email: { subject: `Order confirmed — #${order.orderNumber}`, html },
    };

    if (customerPhone) {
      dispatchPayload.sms = {
        phone: customerPhone,
        message: `Khilona Junction: Order #${order.orderNumber} confirmed. Track at ${webAppUrl}/account/orders/${order.id}`,
      };
    }

    if (userId) {
      await this.dispatch.dispatch(dispatchPayload);
    } else if (dispatchPayload.email) {
      const fallbackEmail = order.guestPhone ?? (order.shippingAddress as { email?: string }).email ?? '';
      await this.sendResendDirect(fallbackEmail, `Order confirmed — #${order.orderNumber}`, html);
    }
  }

  async sendPaymentSuccess(orderId: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order?.userId) return;
    const customerPhone = await this.resolveCustomerPhone(order.userId);
    const payload: DispatchPayload = {
      userId: order.userId,
      title: 'Payment successful',
      message: `Payment for order #${order.orderNumber} was successful.`,
      type: 'payment_success',
      linkUrl: `/account/orders/${order.id}`,
    };
    if (customerPhone) {
      payload.sms = {
        phone: customerPhone,
        message: `Khilona Junction: Payment for order #${order.orderNumber} successful.`,
      };
    }
    await this.dispatch.dispatch(payload);
  }

  async sendPaymentFailed(orderId: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order) return;
    const fallbackEmail = order.guestPhone ?? (order.shippingAddress as { email?: string }).email ?? '';
    const webAppUrl = this.webUrl();
    const html = renderBrandedEmail({
      webAppUrl,
      preheader: `Payment for order #${order.orderNumber} could not be processed`,
      heading: 'Payment unsuccessful',
      paragraphs: [`Your payment for order #${order.orderNumber} could not be processed. No amount has been charged.`],
      cta: { label: 'Retry payment', url: `${webAppUrl}/checkout/failure?order=${order.orderNumber}` },
    });

    if (order.userId) {
      const customerPhone = await this.resolveCustomerPhone(order.userId);
      await this.dispatch.dispatch({
        userId: order.userId,
        title: 'Payment failed',
        message: `Payment for order #${order.orderNumber} failed. You can retry checkout.`,
        type: 'payment_failed',
        linkUrl: `/checkout/failure?order=${order.orderNumber}`,
        email: { subject: `Payment failed — #${order.orderNumber}`, html },
        ...(customerPhone ? { sms: { phone: customerPhone, message: `Khilona Junction: Payment for order #${order.orderNumber} failed. Retry at ${webAppUrl}/checkout` } } : {}),
      });
    } else if (fallbackEmail) {
      await this.sendResendDirect(fallbackEmail, `Payment failed — #${order.orderNumber}`, html);
    }
  }

  async sendOrderCancelled(orderId: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order?.userId) return;
    const customerPhone = await this.resolveCustomerPhone(order.userId);
    await this.dispatch.dispatch({
      userId: order.userId,
      title: 'Order cancelled',
      message: `Your order #${order.orderNumber} has been cancelled.`,
      type: 'order_confirmed',
      linkUrl: `/account/orders/${order.id}`,
      ...(customerPhone ? { sms: { phone: customerPhone, message: `Khilona Junction: Order #${order.orderNumber} cancelled.` } } : {}),
    });
  }

  async sendShipmentUpdate(orderId: string, status: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order?.userId) return;
    const typeMap: Record<string, string> = {
      packed: 'order_packed',
      shipped: 'order_shipped',
      'out for delivery': 'out_for_delivery',
      delivered: 'delivered',
    };
    const type = typeMap[status.toLowerCase()] ?? 'order_shipped';
    const customerPhone = await this.resolveCustomerPhone(order.userId);
    const payload: DispatchPayload = {
      userId: order.userId,
      title: 'Order update',
      message: `Your order #${order.orderNumber} is now ${status}.`,
      type,
      linkUrl: `/account/orders/${order.id}`,
    };
    if (customerPhone) {
      payload.sms = {
        phone: customerPhone,
        message: `Khilona Junction: Order #${order.orderNumber} is now ${status}.`,
      };
    }
    await this.dispatch.dispatch(payload);
  }

  /**
   * Manual courier updates (sent by the shipment outbox worker, never inline).
   * Email and push always (email respects the customer's email preference, as
   * every dispatch does); SMS when the customer has a phone on file.
   */
  async sendShipmentStatus(orderId: string, kind: ShipmentNotificationKind, details: { partner?: string | null; awb?: string | null; trackingUrl?: string | null; message?: string | null }) {
    const [order] = await this.orders.findById(orderId);
    if (!order) return 'skipped:no_order';
    const webAppUrl = this.webUrl();
    const content = buildShipmentNotification({ kind, orderNumber: order.orderNumber, orderUrl: `${webAppUrl}/account/orders/${order.id}`, ...details });
    const html = renderBrandedEmail({
      webAppUrl,
      preheader: content.title,
      heading: content.title,
      paragraphs: content.emailParagraphs,
      cta: { label: content.ctaLabel, url: content.ctaUrl },
    });
    if (!order.userId) {
      // Guests have no inbox, devices or preferences: email to the address they checked out with.
      const email = (order.shippingAddress as { email?: string } | null)?.email ?? '';
      if (!email) return 'skipped:guest_without_email';
      await this.sendResendDirect(email, content.emailSubject, html);
      return 'sent:guest_email';
    }
    const phone = await this.resolveCustomerPhone(order.userId);
    await this.dispatch.dispatch({
      userId: order.userId,
      title: content.title,
      message: content.message,
      type: content.type,
      linkUrl: `/account/orders/${order.id}`,
      email: { subject: content.emailSubject, html },
      ...(phone ? { sms: { phone, message: content.sms } } : {}),
    });
    return 'sent';
  }

  async sendReturnSubmittedForOrder(userId: string, orderId: string, orderNumber: string) {
    const customerPhone = await this.resolveCustomerPhone(userId);
    await this.dispatch.dispatch({
      userId,
      title: 'Return requested',
      message: `Your return for order #${orderNumber} has been submitted.`,
      type: 'return_approved',
      linkUrl: `/account/returns?orderId=${orderId}`,
      ...(customerPhone ? { sms: { phone: customerPhone, message: `Khilona Junction: Return for order #${orderNumber} submitted.` } } : {}),
    });
  }

  async sendReturnApproved(userId: string, orderNumber: string) {
    const customerPhone = await this.resolveCustomerPhone(userId);
    await this.dispatch.dispatch({
      userId,
      title: 'Return approved',
      message: `Your return for order #${orderNumber} has been approved.`,
      type: 'return_approved',
      linkUrl: '/account/returns',
      ...(customerPhone ? { sms: { phone: customerPhone, message: `Khilona Junction: Return for order #${orderNumber} approved.` } } : {}),
    });
  }

  async sendRefundProcessed(userId: string, orderNumber: string, amount: string) {
    const customerPhone = await this.resolveCustomerPhone(userId);
    await this.dispatch.dispatch({
      userId,
      title: 'Refund processed',
      message: `Refund of ₹${amount} for order #${orderNumber} has been processed.`,
      type: 'refund_processed',
      linkUrl: '/account/returns',
      ...(customerPhone ? { sms: { phone: customerPhone, message: `Khilona Junction: Refund of ₹${amount} for order #${orderNumber} processed.` } } : {}),
    });
  }

  async sendPriceDrop(userId: string, productName: string, productSlug: string) {
    await this.dispatch.dispatch({
      userId,
      title: 'Price drop alert',
      message: `${productName} in your wishlist is now at a lower price.`,
      type: 'price_drop',
      linkUrl: `/products/${productSlug}`,
    });
  }

  async sendBackInStock(userId: string, productName: string, productSlug: string) {
    await this.dispatch.dispatch({
      userId,
      title: 'Back in stock',
      message: `${productName} from your wishlist is back in stock.`,
      type: 'back_in_stock',
      linkUrl: `/products/${productSlug}`,
    });
  }

  async sendPasswordChanged(userId: string) {
    const customerPhone = await this.resolveCustomerPhone(userId);
    await this.dispatch.dispatch({
      userId,
      title: 'Password changed',
      message: 'Your account password was changed successfully.',
      type: 'password_changed',
      linkUrl: '/account/security',
      ...(customerPhone ? { sms: { phone: customerPhone, message: 'Khilona Junction: Your password was changed.' } } : {}),
    });
  }
}
