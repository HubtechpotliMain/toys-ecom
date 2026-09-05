/**
 * Meta (Facebook) Pixel helpers for conversion ads.
 *
 * The pixel script itself is loaded by <MetaPixel /> in the root layout.
 * Everything here is a thin, safe wrapper: if the script has not loaded (or
 * was blocked by an ad blocker) every call is a no-op, so tracking can never
 * break the shopping flow.
 *
 * Events wired up (Meta standard events, names must match exactly):
 *   PageView          every route, including client-side navigations
 *   ViewContent       product page
 *   AddToCart         successful add-to-cart
 *   InitiateCheckout  checkout page opened with a non-empty cart
 *   Purchase          order confirmation page (deduplicated per order number)
 */

export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID ?? '1369075972066142';
const CURRENCY = 'INR';
const PURCHASED_KEY = 'kj_fbq_purchased_v1';
const PENDING_ORDER_KEY = 'kj_fbq_pending_order_v1';

type Fbq = ((...args: unknown[]) => void) & {
  loaded?: boolean;
  version?: string;
  queue?: unknown[];
  push?: Fbq;
  callMethod?: (...args: unknown[]) => void;
};

type FbWindow = Window & { fbq?: Fbq; _fbq?: Fbq; __kjMetaPixelInit?: boolean };

/**
 * Installs Meta's queue stub, loads fbevents.js and runs `init` + the first
 * `PageView` — exactly what the official snippet does, but callable from
 * anywhere and idempotent.
 *
 * Why not just the inline <Script>: with `afterInteractive` that snippet
 * runs AFTER hydration, while a product page's ViewContent effect runs AT
 * hydration. Verified on the live site: `fbq` was undefined at that moment,
 * the call was dropped, and only PageView was counted. Bootstrapping here
 * on first use means an early call is queued and flushed once the loader
 * arrives, never lost.
 */
export function ensureFbq(): Fbq | null {
  if (typeof window === 'undefined' || !META_PIXEL_ID) return null;
  const w = window as unknown as FbWindow;
  if (!w.fbq) {
    const stub = function (this: unknown, ...args: unknown[]) {
      if (stub.callMethod) stub.callMethod.apply(stub, args);
      else stub.queue!.push(args);
    } as Fbq;
    stub.push = stub;
    stub.loaded = true;
    stub.version = '2.0';
    stub.queue = [];
    w.fbq = stub;
    if (!w._fbq) w._fbq = stub;
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://connect.facebook.net/en_US/fbevents.js';
    const first = document.getElementsByTagName('script')[0];
    if (first?.parentNode) first.parentNode.insertBefore(s, first);
    else document.head.appendChild(s);
  }
  if (!w.__kjMetaPixelInit) {
    w.__kjMetaPixelInit = true;
    w.fbq('init', META_PIXEL_ID);
    w.fbq('track', 'PageView');
  }
  return w.fbq;
}

function fbq(): Fbq | null {
  return ensureFbq();
}

function num(v: string | number | null | undefined): number {
  const n = typeof v === 'number' ? v : Number(v ?? 0);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

export function fbqTrack(event: string, params?: Record<string, unknown>, eventId?: string): void {
  const f = fbq();
  if (!f) return;
  try {
    if (eventId) f('track', event, params ?? {}, { eventID: eventId });
    else f('track', event, params ?? {});
  } catch {
    /* never let analytics throw into UI code */
  }
}

export function fbqPageView(): void {
  fbqTrack('PageView');
}

export function fbqViewContent(p: { id: string; name: string; price: string | number; category?: string | null }): void {
  fbqTrack('ViewContent', {
    content_ids: [p.id],
    content_name: p.name,
    content_type: 'product',
    ...(p.category ? { content_category: p.category } : {}),
    value: num(p.price),
    currency: CURRENCY,
  });
}

export function fbqAddToCart(p: { id: string; name: string; price: string | number; quantity: number }): void {
  fbqTrack('AddToCart', {
    content_ids: [p.id],
    content_name: p.name,
    content_type: 'product',
    contents: [{ id: p.id, quantity: p.quantity, item_price: num(p.price) }],
    value: num(p.price) * p.quantity,
    currency: CURRENCY,
  });
}

export interface PixelCartSnapshot {
  value: number;
  numItems: number;
  contentIds: string[];
  contents: Array<{ id: string; quantity: number; item_price: number }>;
}

export function cartSnapshot(cart: {
  items: Array<{ quantity: number; product: { id: string; pricing: { sellingPrice: string } } }>;
  totals: { grandTotal: string } | null;
  subtotal: string;
}): PixelCartSnapshot {
  return {
    value: num(cart.totals?.grandTotal ?? cart.subtotal),
    numItems: cart.items.reduce((n, i) => n + i.quantity, 0),
    contentIds: cart.items.map((i) => i.product.id),
    contents: cart.items.map((i) => ({ id: i.product.id, quantity: i.quantity, item_price: num(i.product.pricing.sellingPrice) })),
  };
}

export function fbqInitiateCheckout(s: PixelCartSnapshot): void {
  fbqTrack('InitiateCheckout', {
    content_ids: s.contentIds,
    contents: s.contents,
    content_type: 'product',
    num_items: s.numItems,
    value: s.value,
    currency: CURRENCY,
  });
}

/**
 * Guests have no session to read the order back from on the success page, so
 * the cart snapshot is stashed when the order is placed and consumed there.
 */
export function rememberPendingOrder(s: PixelCartSnapshot): void {
  try {
    window.sessionStorage.setItem(PENDING_ORDER_KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
}

export function takePendingOrder(): PixelCartSnapshot | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_ORDER_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(PENDING_ORDER_KEY);
    return JSON.parse(raw) as PixelCartSnapshot;
  } catch {
    return null;
  }
}

/** Fires Purchase once per order number (success page can be reloaded / revisited). */
export function fbqPurchaseOnce(orderNumber: string, s: PixelCartSnapshot): boolean {
  let done: string[] = [];
  try {
    done = JSON.parse(window.localStorage.getItem(PURCHASED_KEY) ?? '[]') as string[];
  } catch {
    done = [];
  }
  if (done.includes(orderNumber)) return false;
  fbqTrack(
    'Purchase',
    {
      content_ids: s.contentIds,
      contents: s.contents,
      content_type: 'product',
      num_items: s.numItems,
      value: s.value,
      currency: CURRENCY,
      order_id: orderNumber,
    },
    `purchase-${orderNumber}`,
  );
  try {
    window.localStorage.setItem(PURCHASED_KEY, JSON.stringify([...done.slice(-49), orderNumber]));
  } catch {
    /* storage unavailable */
  }
  return true;
}
