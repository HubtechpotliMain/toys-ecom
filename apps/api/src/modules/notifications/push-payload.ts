/**
 * Pure mapping from an outbox row to an Expo push payload — kept free of
 * Nest/DB so it is unit-testable and shared by tests and the sender.
 */
export interface PushPayloadInput {
  type: string;
  title: string;
  body: string;
  linkUrl: string | null;
  notificationId: string | null;
  webUrl: string;
}

export interface PushPayload {
  title: string;
  body: string;
  data: { type: string; url: string | null; notificationId: string | null };
  sound: 'default';
  channelId: 'orders' | 'promotions';
  priority: 'high' | 'default';
}

const PROMO_TYPES = new Set(['offer', 'festival_offer', 'coupon_received', 'wishlist_reminder', 'new_feature', 'price_drop', 'back_in_stock']);

/**
 * `linkUrl` in the inbox is a storefront path (`/account/orders/<id>`); the
 * push carries the absolute web URL so the app's universal-link handler and
 * the website resolve it identically.
 */
export function absoluteLink(webUrl: string, linkUrl: string | null): string | null {
  if (!linkUrl) return null;
  if (/^https?:\/\//i.test(linkUrl)) return linkUrl;
  const base = webUrl.replace(/\/$/, '');
  return `${base}${linkUrl.startsWith('/') ? '' : '/'}${linkUrl}`;
}

export function pushPayloadFor(input: PushPayloadInput): PushPayload {
  const promo = PROMO_TYPES.has(input.type);
  return {
    title: input.title,
    body: input.body,
    data: { type: input.type, url: absoluteLink(input.webUrl, input.linkUrl), notificationId: input.notificationId },
    sound: 'default',
    channelId: promo ? 'promotions' : 'orders',
    priority: promo ? 'default' : 'high',
  };
}
