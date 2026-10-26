/**
 * Storefront e-commerce events — the single module that talks to GA4 (via the
 * GTM dataLayer) and to the Meta Pixel.
 *
 * Conventions (keep them identical everywhere, and in any future server-side
 * Conversions API / Measurement Protocol sender):
 *   - item id      = product slug. It is the `g:id` of the Merchant Center feed,
 *                    so GA4/Ads items and Meta content_ids match the catalogue.
 *   - currency     = INR.
 *   - order id     = order number (e.g. KJ1001): GA4 `transaction_id` and Meta
 *                    `eventID`, so the same purchase can never count twice.
 *   - purchase value = the amount the customer pays: GST-inclusive item prices
 *                    after coupons, plus delivery, plus the COD handling fee.
 *                    `shipping` carries the delivery fee, `cod_fee` the COD fee,
 *                    `tax` the GST already inside the price (informational).
 *
 * Consent: nothing is pushed to the dataLayer without analytics or marketing
 * consent, and nothing reaches Meta without marketing consent (enforced again
 * inside the bootstrap's runtime). Every function is a silent no-op on the
 * server, without consent, or if a tag is blocked — tracking can never break
 * shopping or checkout.
 */
import { consentRuntime } from './consent-bootstrap';

const CURRENCY = 'INR';
const PURCHASED_KEY = 'kj_purchase_tracked_v2';
const PENDING_PURCHASE_KEY = 'kj_purchase_pending_v2';

export interface TrackItem {
  /** Product slug. */
  id: string;
  name: string;
  price: number | string;
  quantity?: number;
  brand?: string | null;
  category?: string | null;
}

function money(v: number | string | null | undefined): number {
  const n = typeof v === 'number' ? v : Number(v ?? 0);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

function ga4Items(items: TrackItem[]) {
  return items.map((i, index) => ({
    item_id: i.id,
    item_name: i.name,
    price: money(i.price),
    quantity: i.quantity ?? 1,
    index,
    ...(i.brand ? { item_brand: i.brand } : {}),
    ...(i.category ? { item_category: i.category } : {}),
  }));
}

function metaContents(items: TrackItem[]) {
  return items.map((i) => ({ id: i.id, quantity: i.quantity ?? 1, item_price: money(i.price) }));
}

function itemsValue(items: TrackItem[]): number {
  return money(items.reduce((s, i) => s + money(i.price) * (i.quantity ?? 1), 0));
}

/** GA4 e-commerce event, only with analytics or marketing consent. */
function pushEcommerce(event: string, ecommerce: Record<string, unknown>): void {
  const runtime = consentRuntime();
  if (!runtime || !(runtime.granted('analytics') || runtime.granted('marketing'))) return;
  try {
    const w = window as unknown as { dataLayer?: unknown[] };
    w.dataLayer = w.dataLayer ?? [];
    // GA4 merges ecommerce objects across pushes unless the previous is cleared.
    w.dataLayer.push({ ecommerce: null });
    w.dataLayer.push({ event, ecommerce });
  } catch {
    /* never let analytics throw into UI code */
  }
}

/** Meta standard event; the runtime drops it without marketing consent. */
function meta(event: string, params: Record<string, unknown>, eventId?: string): void {
  try {
    const runtime = consentRuntime();
    if (!runtime) return;
    if (eventId) runtime.track('track', event, params, { eventID: eventId });
    else runtime.track('track', event, params);
  } catch {
    /* never let analytics throw into UI code */
  }
}

/** Meta PageView for a client-side navigation (the first load is sent by the bootstrap). */
export function trackPageView(): void {
  meta('PageView', {});
}

export function trackViewItem(item: TrackItem): void {
  const value = money(item.price);
  pushEcommerce('view_item', { currency: CURRENCY, value, items: ga4Items([item]) });
  meta('ViewContent', {
    content_ids: [item.id],
    content_name: item.name,
    content_type: 'product',
    ...(item.category ? { content_category: item.category } : {}),
    value,
    currency: CURRENCY,
  });
}

export function trackSearch(term: string, resultCount?: number): void {
  const q = term.trim();
  if (!q) return;
  pushEcommerce('search', { search_term: q, ...(resultCount != null ? { results: resultCount } : {}) });
  meta('Search', { search_string: q, ...(resultCount != null ? { num_results: resultCount } : {}) });
}

export function trackAddToCart(item: TrackItem): void {
  const value = itemsValue([item]);
  pushEcommerce('add_to_cart', { currency: CURRENCY, value, items: ga4Items([item]) });
  meta('AddToCart', {
    content_ids: [item.id],
    content_name: item.name,
    content_type: 'product',
    contents: metaContents([item]),
    value,
    currency: CURRENCY,
  });
}

export function trackBeginCheckout(items: TrackItem[], value: number | string): void {
  if (!items.length) return;
  pushEcommerce('begin_checkout', { currency: CURRENCY, value: money(value), items: ga4Items(items) });
  meta('InitiateCheckout', {
    content_ids: items.map((i) => i.id),
    contents: metaContents(items),
    content_type: 'product',
    num_items: items.reduce((n, i) => n + (i.quantity ?? 1), 0),
    value: money(value),
    currency: CURRENCY,
  });
}

export function trackAddPaymentInfo(paymentType: 'online' | 'cod', items: TrackItem[], value: number | string): void {
  pushEcommerce('add_payment_info', {
    currency: CURRENCY,
    value: money(value),
    payment_type: paymentType,
    items: ga4Items(items),
  });
  meta('AddPaymentInfo', {
    content_ids: items.map((i) => i.id),
    content_type: 'product',
    value: money(value),
    currency: CURRENCY,
  });
}

// ─── Purchase ────────────────────────────────────────────────────────────────

/** The server order a Purchase is reported from — never the browser cart. */
export interface PurchaseOrder {
  orderNumber: string;
  totalAmount: string | number;
  shippingAmount?: string | number | null;
  codFee?: string | number | null;
  taxAmount?: string | number | null;
  discountAmount?: string | number | null;
  paymentMethod?: string | null;
  couponCode?: string | null;
  items: Array<{
    productSlug?: string | null;
    variantSku?: string | null;
    productName: string;
    unitPrice: string | number;
    quantity: number;
  }>;
}

/** Narrows an API order detail to what a Purchase event reports. */
export function toPurchaseOrder(
  order: {
    orderNumber: string;
    totalAmount: string | number;
    shippingAmount?: string | number | null;
    codFee?: string | number | null;
    taxAmount?: string | number | null;
    discountAmount?: string | number | null;
    paymentMethod?: string | null;
    items?: Array<{
      productSlug?: string | null;
      variantSku?: string | null;
      productName: string;
      unitPrice: string | number;
      quantity: number;
    }> | null;
  },
  couponCode: string | null = null,
): PurchaseOrder {
  return {
    orderNumber: order.orderNumber,
    totalAmount: order.totalAmount,
    shippingAmount: order.shippingAmount ?? null,
    codFee: order.codFee ?? null,
    taxAmount: order.taxAmount ?? null,
    discountAmount: order.discountAmount ?? null,
    paymentMethod: order.paymentMethod ?? null,
    couponCode,
    items: (order.items ?? []).map((i) => ({
      productSlug: i.productSlug ?? null,
      variantSku: i.variantSku ?? null,
      productName: i.productName,
      unitPrice: i.unitPrice,
      quantity: i.quantity,
    })),
  };
}

interface PendingPurchase {
  order: PurchaseOrder;
  /** Set only once the server confirmed payment (prepaid) or the COD order. */
  confirmed: boolean;
}

function readJson<T>(storage: Storage, key: string): T | null {
  try {
    const raw = storage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/**
 * Stashes the order the API returned when it was placed, so the success page
 * can report it (guests cannot read their order back there). Not reportable
 * until `markPurchaseConfirmed` — a placed-but-unpaid order is not a sale.
 */
export function rememberPlacedOrder(order: PurchaseOrder): void {
  try {
    const pending: PendingPurchase = { order, confirmed: false };
    window.sessionStorage.setItem(PENDING_PURCHASE_KEY, JSON.stringify(pending));
  } catch {
    /* storage unavailable */
  }
}

/** Called where the client learns the server confirmed the order. */
export function markPurchaseConfirmed(orderNumber: string): void {
  try {
    const pending = readJson<PendingPurchase>(window.sessionStorage, PENDING_PURCHASE_KEY);
    if (!pending || pending.order.orderNumber !== orderNumber) return;
    pending.confirmed = true;
    window.sessionStorage.setItem(PENDING_PURCHASE_KEY, JSON.stringify(pending));
  } catch {
    /* storage unavailable */
  }
}

/** A server order is a completed purchase: captured prepaid, or a confirmed COD order. */
export function isConfirmedPurchase(order: { paymentStatus?: string | null; paymentMethod?: string | null; status?: string | null }): boolean {
  if (order.paymentStatus === 'captured') return true;
  const status = String(order.status ?? '');
  return String(order.paymentMethod ?? '') === 'cod' && !['pending', 'failed', 'cancelled', 'refunded', ''].includes(status);
}

function alreadyTracked(orderNumber: string): boolean {
  const done = readJson<string[]>(window.localStorage, PURCHASED_KEY) ?? [];
  return done.includes(orderNumber);
}

function markTracked(orderNumber: string): void {
  try {
    const done = readJson<string[]>(window.localStorage, PURCHASED_KEY) ?? [];
    window.localStorage.setItem(PURCHASED_KEY, JSON.stringify([...done.filter((n) => n !== orderNumber).slice(-49), orderNumber]));
  } catch {
    /* storage unavailable */
  }
}

/**
 * Reports a confirmed order exactly once per browser, keyed by order number.
 * The marker is written only after the event was handed to a consented tag, so
 * a visit without consent does not burn the order's one report. Cross-device
 * duplicates are removed by GA4 (transaction_id) and Meta (eventID).
 */
export function trackPurchaseOnce(order: PurchaseOrder): boolean {
  if (typeof window === 'undefined' || !order.orderNumber) return false;
  const runtime = consentRuntime();
  if (!runtime || !(runtime.granted('analytics') || runtime.granted('marketing'))) return false;
  if (alreadyTracked(order.orderNumber)) return false;

  const items: TrackItem[] = order.items.map((i) => ({
    id: i.productSlug ?? i.variantSku ?? i.productName,
    name: i.productName,
    price: i.unitPrice,
    quantity: i.quantity,
  }));
  const value = money(order.totalAmount);
  pushEcommerce('purchase', {
    transaction_id: order.orderNumber,
    currency: CURRENCY,
    value,
    shipping: money(order.shippingAmount),
    tax: money(order.taxAmount),
    cod_fee: money(order.codFee),
    payment_type: order.paymentMethod === 'cod' ? 'cod' : 'online',
    ...(order.couponCode ? { coupon: order.couponCode } : {}),
    items: ga4Items(items),
  });
  meta(
    'Purchase',
    {
      content_ids: items.map((i) => i.id),
      contents: metaContents(items),
      content_type: 'product',
      num_items: items.reduce((n, i) => n + (i.quantity ?? 1), 0),
      value,
      currency: CURRENCY,
      order_id: order.orderNumber,
    },
    order.orderNumber,
  );
  markTracked(order.orderNumber);
  return true;
}

/** The stashed order for `orderNumber`, only once the server has confirmed it. Read-only. */
export function readConfirmedPendingOrder(orderNumber: string): PurchaseOrder | null {
  try {
    const pending = readJson<PendingPurchase>(window.sessionStorage, PENDING_PURCHASE_KEY);
    return pending?.confirmed && pending.order.orderNumber === orderNumber ? pending.order : null;
  } catch {
    return null;
  }
}

/**
 * Success-page entry point: reports the stashed order if — and only if — the
 * server confirmed it and it is the order this page is for.
 */
export function trackConfirmedPendingPurchase(orderNumber: string): boolean {
  try {
    const pending = readJson<PendingPurchase>(window.sessionStorage, PENDING_PURCHASE_KEY);
    if (!pending || !pending.confirmed || pending.order.orderNumber !== orderNumber) return false;
    const sent = trackPurchaseOnce(pending.order);
    if (sent) window.sessionStorage.removeItem(PENDING_PURCHASE_KEY);
    return sent;
  } catch {
    return false;
  }
}
