/**
 * Customer messages for shipment updates (manual courier bookings). Pure, so
 * the exact wording is testable. Only customer-safe values come in: partner
 * name, AWB, tracking link and the customer message staff approved.
 */
export const SHIPMENT_NOTIFICATION_KINDS = ['shipped', 'out_for_delivery', 'delivery_failed', 'delivered', 'on_hold'] as const;
export type ShipmentNotificationKind = (typeof SHIPMENT_NOTIFICATION_KINDS)[number];

export interface ShipmentNotificationInput {
  kind: ShipmentNotificationKind;
  orderNumber: string;
  orderUrl: string;
  partner?: string | null;
  awb?: string | null;
  trackingUrl?: string | null;
  message?: string | null;
}

export interface ShipmentNotificationContent {
  /** In-app / push notification type (matches TRANSACTIONAL_PUSH_TYPES). */
  type: string;
  title: string;
  message: string;
  emailSubject: string;
  emailParagraphs: string[];
  ctaLabel: string;
  ctaUrl: string;
  sms: string;
}

const TITLES: Record<ShipmentNotificationKind, { type: string; title: string; headline: (n: string) => string }> = {
  shipped: { type: 'order_shipped', title: 'Order shipped', headline: (n) => `Your order #${n} has shipped` },
  out_for_delivery: { type: 'out_for_delivery', title: 'Out for delivery', headline: (n) => `Your order #${n} is out for delivery today` },
  delivery_failed: { type: 'order_shipped', title: 'Delivery attempt failed', headline: (n) => `We couldn't deliver order #${n} today` },
  delivered: { type: 'delivered', title: 'Order delivered', headline: (n) => `Your order #${n} has been delivered` },
  on_hold: { type: 'order_confirmed', title: 'Action needed on your order', headline: (n) => `Your order #${n} needs your attention` },
};

export function buildShipmentNotification(input: ShipmentNotificationInput): ShipmentNotificationContent {
  const t = TITLES[input.kind];
  const headline = t.headline(input.orderNumber);
  const via = input.partner && input.awb ? `${input.partner}, tracking number ${input.awb}` : input.awb ? `tracking number ${input.awb}` : null;
  const paragraphs = [`${headline}.`];
  if (input.message) paragraphs.push(input.message);
  if (via && input.kind !== 'on_hold') paragraphs.push(`Courier: ${via}.`);
  if (input.kind === 'delivery_failed') paragraphs.push('Contact us to reschedule or fix your address and the courier will try again.');
  const ctaUrl = input.kind !== 'on_hold' && input.trackingUrl ? input.trackingUrl : input.orderUrl;
  const smsTail = input.kind !== 'on_hold' && input.trackingUrl ? ` Track: ${input.trackingUrl}` : ` Details: ${input.orderUrl}`;
  return {
    type: t.type,
    title: t.title,
    message: input.message ? `${headline}. ${input.message}` : `${headline}.`,
    emailSubject: `${t.title} — #${input.orderNumber}`,
    emailParagraphs: paragraphs,
    ctaLabel: input.kind !== 'on_hold' && input.trackingUrl ? `Track on ${input.partner ?? 'the courier site'}` : 'View your order',
    ctaUrl,
    sms: `Khilona Junction: ${headline}.${via && input.kind !== 'on_hold' ? ` ${via}.` : ''}${smsTail}`.slice(0, 300),
  };
}
