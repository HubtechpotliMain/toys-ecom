/**
 * Meta (Facebook) Pixel helpers for conversion ads.
 *
 * Events wired up (Meta standard events, names must match exactly):
 *   PageView          every route, including client-side navigations
 *   ViewContent       product page
 *   AddToCart         successful add-to-cart
 *   InitiateCheckout  checkout page opened with a non-empty cart
 *   Purchase          order confirmation page (deduplicated per order number)
 *
 * Loading strategy — why this is not the plain snippet:
 * The site's Google Tag Manager container (GTM-TBS6L6VM) also carries a Meta
 * Pixel tag for the same id. Verified on the live site: when React hydrated
 * before GTM ran, our snippet's queue stub was replaced by GTM's own stub and
 * every event we had queued (init, PageView, ViewContent) was discarded —
 * product pages counted a single PageView. GTM is therefore the sole pixel
 * loader. This module buffers conversion events until GTM's real fbevents.js
 * is present and registers our pixel only if GTM has not already done so.
 * Every call is a no-op when the script is blocked, so tracking can never
 * break the shopping flow.
 */

export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID ?? '1369075972066142';
const CURRENCY = 'INR';
const PURCHASED_KEY = 'kj_fbq_purchased_v1';
const PENDING_ORDER_KEY = 'kj_fbq_pending_order_v1';
/** Give up buffering after this long (blocked script, offline). */
const READY_TIMEOUT_MS = 20_000;
const POLL_MS = 100;

type Fbq = ((...args: unknown[]) => void) & {
  loaded?: boolean;
  version?: string;
  queue?: unknown[];
  push?: Fbq;
  callMethod?: (...args: unknown[]) => void;
  getState?: () => { pixels?: Array<{ id: string }> };
};

type FbWindow = Window & { fbq?: Fbq; _fbq?: Fbq };

function win(): FbWindow | null {
  return typeof window === 'undefined' ? null : (window as unknown as FbWindow);
}

/** The real library, once fbevents.js has executed (the stub has no callMethod). */
function loadedFbq(): Fbq | null {
  const w = win();
  const f = w?.fbq;
  return f && typeof f.callMethod === 'function' ? f : null;
}

let pending: Array<(f: Fbq) => void> = [];
let polling = false;
let pollStarted = 0;

/**
 * True once GTM's Meta Pixel tag has registered our pixel id.
 *
 * This module never calls `fbq('init', ...)`. GTM is the sole loader *and* the
 * sole owner of the pixel registration — that is the one initialisation path.
 *
 * It used to init here when `getState()` did not yet list the pixel, which
 * looked safe but is a race, not a guard: fbevents.js executes before GTM's
 * Meta Pixel tag fires, so between those two moments the library is "loaded"
 * with no pixels registered. Any conversion event landing in that window made
 * us init first, and GTM's own tag then init'd the same id a moment later —
 * which is exactly what Meta reports as
 * "[Meta Pixel] - Duplicate Pixel ID: 1369075972066142".
 *
 * Waiting instead of racing also fixes the double counting the warning was
 * pointing at: one registration means one PageView and one of each conversion
 * event, rather than two pixels each firing their own.
 */
function pixelReady(): Fbq | null {
  const f = loadedFbq();
  if (!f) return null;
  const registered = f.getState?.()?.pixels?.some((p) => p.id === META_PIXEL_ID) ?? false;
  return registered ? f : null;
}

function flush(f: Fbq): void {
  const batch = pending;
  pending = [];
  for (const cb of batch) {
    try {
      cb(f);
    } catch {
      /* never let analytics throw into UI code */
    }
  }
}

function startPolling(): void {
  if (polling || !win()) return;
  polling = true;
  pollStarted = Date.now();
  const tick = () => {
    const f = pixelReady();
    if (f) {
      polling = false;
      flush(f);
      return;
    }
    const elapsed = Date.now() - pollStarted;
    if (elapsed >= READY_TIMEOUT_MS) {
      polling = false;
      pending = [];
      return;
    }
    setTimeout(tick, POLL_MS);
  };
  setTimeout(tick, POLL_MS);
}

/**
 * Runs `cb` against GTM's pixel, now or as soon as GTM has registered it.
 * If GTM never does (container blocked, offline), the queue is dropped after
 * READY_TIMEOUT_MS and nothing is sent — analytics must never affect checkout.
 */
function withFbq(cb: (f: Fbq) => void): void {
  if (!win() || !META_PIXEL_ID) return;
  const f = pixelReady();
  if (f) {
    try {
      cb(f);
    } catch {
      /* never let analytics throw into UI code */
    }
    return;
  }
  pending.push(cb);
  startPolling();
}

/**
 * Called once from the root layout. Starts the poll so conversion events fired
 * early in a page's life are buffered rather than dropped. It does not track
 * PageView: GTM's own Meta Pixel tag owns PageView, on first load and on SPA
 * navigations, and sending one here too would double-count every view.
 */
export function ensureFbq(): void {
  withFbq(() => undefined);
}

function num(v: string | number | null | undefined): number {
  const n = typeof v === 'number' ? v : Number(v ?? 0);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

export function fbqTrack(event: string, params?: Record<string, unknown>, eventId?: string): void {
  withFbq((f) => {
    if (eventId) f('track', event, params ?? {}, { eventID: eventId });
    else f('track', event, params ?? {});
  });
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
