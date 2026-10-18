// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONSENT_STORAGE_KEY, consentBootstrapScript } from '../analytics/consent-bootstrap';

/**
 * Executes the exact bootstrap string layout.tsx ships, in a fresh jsdom
 * window state, and asserts what may load and what may be sent under each
 * consent state. No network: injected <script> tags are inspected, not run.
 */

const GTM = 'GTM-TBS6L6VM';
const PIXEL = '1369075972066142';

type W = Window & {
  dataLayer: unknown[];
  fbq: ((...a: unknown[]) => void) & { queue: IArguments[]; callMethod?: (...a: unknown[]) => void };
  __kjConsent?: { apply(c: { analytics: boolean; marketing: boolean }): void; granted(p: string): boolean };
};
const w = () => window as unknown as W;

function boot(stored?: { analytics: boolean; marketing: boolean; decidedAt?: string }) {
  if (stored) {
    window.localStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify({ essential: true, decidedAt: new Date().toISOString(), ...stored }),
    );
  }
  new Function(consentBootstrapScript({ gtmId: GTM, pixelId: PIXEL }))();
}

const injected = (id: string) => document.getElementById(id) as HTMLScriptElement | null;
const queued = () => w().fbq.queue.map((a) => Array.from(a));
const consentCalls = (kind: 'default' | 'update') =>
  w().dataLayer.filter((e) => {
    const args = Array.from((e as IArguments) ?? []);
    return args[0] === 'consent' && args[1] === kind;
  }).map((e) => Array.from(e as IArguments)[2] as Record<string, string>);

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.head.innerHTML = '';
  for (const k of ['dataLayer', 'gtag', 'fbq', '_fbq', '__kjConsent']) delete (window as unknown as Record<string, unknown>)[k];
});

describe('consent bootstrap — before any choice', () => {
  it('sets every non-essential Consent Mode purpose to denied before GTM can exist', () => {
    boot();
    expect(consentCalls('default')[0]).toMatchObject({
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'denied',
    });
  });

  it('loads neither GTM nor the Meta Pixel', () => {
    boot();
    expect(injected('kj-gtm')).toBeNull();
    expect(injected('kj-fbevents')).toBeNull();
  });

  it("neutralises the GTM container's own Meta Pixel tag (init + PageView, three triggers)", () => {
    boot();
    // What GTM's Custom HTML tag runs: its snippet returns early because fbq exists…
    const before = queued().length;
    for (let i = 0; i < 3; i += 1) {
      w().fbq('init', PIXEL);
      w().fbq('track', 'PageView');
      w().fbq('consent', 'grant');
      // any other Meta tag a container might carry
      w().fbq('track', 'Purchase', { value: 1 });
      w().fbq('trackCustom', 'Anything');
      w().fbq('trackSingle', PIXEL, 'ViewContent');
    }
    // …and none of its init / PageView / consent calls get through.
    expect(queued().length).toBe(before);
    expect(queued()).toEqual([['consent', 'revoke']]);
  });
});

describe('consent bootstrap — choices', () => {
  it('essential only: still nothing loads', () => {
    boot({ analytics: false, marketing: false });
    expect(injected('kj-gtm')).toBeNull();
    expect(injected('kj-fbevents')).toBeNull();
    expect(consentCalls('update').at(-1)).toMatchObject({ analytics_storage: 'denied', ad_storage: 'denied' });
  });

  it('analytics only: GTM loads with ads denied; the pixel stays off', () => {
    boot({ analytics: true, marketing: false });
    expect(injected('kj-gtm')?.src).toBe(`https://www.googletagmanager.com/gtm.js?id=${GTM}`);
    expect(injected('kj-fbevents')).toBeNull();
    expect(consentCalls('update').at(-1)).toMatchObject({
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
    // The Consent Mode update is queued BEFORE gtm.js, so tags start with it.
    const updateIdx = w().dataLayer.findIndex((e) => Array.from((e as IArguments) ?? [])[1] === 'update');
    const gtmIdx = w().dataLayer.findIndex((e) => (e as { event?: string }).event === 'gtm.js');
    expect(updateIdx).toBeGreaterThanOrEqual(0);
    expect(updateIdx).toBeLessThan(gtmIdx);
  });

  it('accept all: one pixel init, one PageView, consent granted, fbevents.js loaded once', () => {
    boot({ analytics: true, marketing: true });
    expect(injected('kj-fbevents')?.src).toBe('https://connect.facebook.net/en_US/fbevents.js');
    expect(queued()).toEqual([
      ['consent', 'revoke'],
      ['consent', 'grant'],
      ['init', PIXEL],
      ['track', 'PageView'],
    ]);
    // Re-applying (banner re-save) never initialises or counts a PageView twice.
    w().__kjConsent!.apply({ analytics: true, marketing: true });
    expect(queued().filter((a) => a[0] === 'init')).toHaveLength(1);
    expect(queued().filter((a) => a[1] === 'PageView')).toHaveLength(1);
    expect(document.querySelectorAll('#kj-fbevents')).toHaveLength(1);
    expect(document.querySelectorAll('#kj-gtm')).toHaveLength(1);
  });

  it('a choice made on the banner starts the permitted tags immediately', () => {
    boot();
    w().__kjConsent!.apply({ analytics: true, marketing: false });
    expect(injected('kj-gtm')).not.toBeNull();
    expect(injected('kj-fbevents')).toBeNull();
  });

  it('withdrawing marketing revokes Meta consent', () => {
    boot({ analytics: true, marketing: true });
    w().__kjConsent!.apply({ analytics: true, marketing: false });
    expect(queued().at(-1)).toEqual(['consent', 'revoke']);
    expect(w().__kjConsent!.granted('marketing')).toBe(false);
  });

  it('ignores a stored choice older than 12 months, so the visitor is asked again', () => {
    const old = new Date(Date.now() - 400 * 24 * 60 * 60 * 1000).toISOString();
    boot({ analytics: true, marketing: true, decidedAt: old });
    expect(injected('kj-gtm')).toBeNull();
    expect(injected('kj-fbevents')).toBeNull();
  });

  it('ignores a corrupt stored choice', () => {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, '{not json');
    boot();
    expect(injected('kj-gtm')).toBeNull();
  });

  it('runs once even if the script is included twice', () => {
    boot({ analytics: true, marketing: true });
    boot();
    expect(document.querySelectorAll('#kj-gtm')).toHaveLength(1);
    expect(consentCalls('default')).toHaveLength(1);
  });
});

describe('consent bootstrap — script safety', () => {
  it('never interpolates an id that is not of the documented shape', () => {
    const script = consentBootstrapScript({ gtmId: 'GTM-X</script><script>alert(1)', pixelId: '1;alert(1)' });
    expect(script).not.toContain('</script>');
    expect(script).not.toContain('alert');
    expect(script).toContain('"gtm":null');
    expect(script).toContain('"pixel":null');
  });
});

// ─── Events ──────────────────────────────────────────────────────────────────

const ORDER = {
  orderNumber: 'KJ1001',
  totalAmount: '358.00',
  shippingAmount: '49.00',
  codFee: '10.00',
  taxAmount: '45.61',
  paymentMethod: 'cod',
  items: [{ productSlug: 'red-racer', productName: 'Red Racer', unitPrice: '299.00', quantity: 1 }],
};

async function events() {
  vi.resetModules();
  return import('../analytics/events');
}

const purchases = () =>
  w().dataLayer.filter((e) => (e as { event?: string }).event === 'purchase') as Array<{
    ecommerce: Record<string, unknown>;
  }>;

describe('tracking events and consent', () => {
  afterEach(() => vi.restoreAllMocks());

  it('pushes nothing to the dataLayer and nothing to Meta without consent', async () => {
    boot();
    const ev = await events();
    const before = w().dataLayer.length;
    ev.trackViewItem({ id: 'red-racer', name: 'Red Racer', price: '299.00' });
    ev.trackAddToCart({ id: 'red-racer', name: 'Red Racer', price: '299.00', quantity: 2 });
    ev.trackSearch('car', 12);
    expect(w().dataLayer.length).toBe(before);
    expect(queued()).toEqual([['consent', 'revoke']]);
  });

  it('with analytics only: GA4 events flow, Meta stays silent', async () => {
    boot({ analytics: true, marketing: false });
    const ev = await events();
    ev.trackAddToCart({ id: 'red-racer', name: 'Red Racer', price: '299.00', quantity: 2 });
    const atc = w().dataLayer.find((e) => (e as { event?: string }).event === 'add_to_cart') as {
      ecommerce: { value: number; currency: string; items: Array<{ item_id: string; quantity: number }> };
    };
    expect(atc.ecommerce).toMatchObject({ currency: 'INR', value: 598 });
    expect(atc.ecommerce.items[0]).toMatchObject({ item_id: 'red-racer', quantity: 2 });
    expect(queued().some((a) => a[1] === 'AddToCart')).toBe(false);
  });

  it('with marketing: Meta receives the standard events with slug ids and INR', async () => {
    boot({ analytics: true, marketing: true });
    const ev = await events();
    ev.trackViewItem({ id: 'red-racer', name: 'Red Racer', price: '299.00' });
    ev.trackSearch('car', 12);
    ev.trackBeginCheckout([{ id: 'red-racer', name: 'Red Racer', price: '299', quantity: 1 }], '348.00');
    ev.trackAddPaymentInfo('cod', [{ id: 'red-racer', name: 'Red Racer', price: '299', quantity: 1 }], '358.00');
    const names = queued().filter((a) => a[0] === 'track').map((a) => a[1]);
    expect(names).toEqual(['PageView', 'ViewContent', 'Search', 'InitiateCheckout', 'AddPaymentInfo']);
    const vc = queued().find((a) => a[1] === 'ViewContent')![2] as Record<string, unknown>;
    expect(vc).toMatchObject({ content_ids: ['red-racer'], currency: 'INR', value: 299 });
  });
});

describe('Purchase', () => {
  it('is not reported for an order that was placed but not confirmed', async () => {
    boot({ analytics: true, marketing: true });
    const ev = await events();
    ev.rememberPlacedOrder(ev.toPurchaseOrder(ORDER));
    expect(ev.trackConfirmedPendingPurchase('KJ1001')).toBe(false);
    expect(purchases()).toHaveLength(0);
  });

  it('is reported once the server confirmed it, with the server totals', async () => {
    boot({ analytics: true, marketing: true });
    const ev = await events();
    ev.rememberPlacedOrder(ev.toPurchaseOrder(ORDER));
    ev.markPurchaseConfirmed('KJ1001');
    expect(ev.trackConfirmedPendingPurchase('KJ1001')).toBe(true);
    expect(purchases()).toHaveLength(1);
    expect(purchases()[0]!.ecommerce).toMatchObject({
      transaction_id: 'KJ1001',
      currency: 'INR',
      value: 358,
      shipping: 49,
      cod_fee: 10,
      payment_type: 'cod',
    });
    const meta = queued().find((a) => a[1] === 'Purchase')!;
    expect(meta[2]).toMatchObject({ value: 358, currency: 'INR', content_ids: ['red-racer'] });
    expect(meta[3]).toEqual({ eventID: 'KJ1001' });
  });

  it('never fires twice: refresh, revisit, or a second confirmation path', async () => {
    boot({ analytics: true, marketing: true });
    const ev = await events();
    ev.rememberPlacedOrder(ev.toPurchaseOrder(ORDER));
    ev.markPurchaseConfirmed('KJ1001');
    ev.trackConfirmedPendingPurchase('KJ1001');
    // the signed-in fallback on the same page, then a reload of the page
    ev.trackPurchaseOnce(ev.toPurchaseOrder(ORDER));
    ev.rememberPlacedOrder(ev.toPurchaseOrder(ORDER));
    ev.markPurchaseConfirmed('KJ1001');
    ev.trackConfirmedPendingPurchase('KJ1001');
    expect(purchases()).toHaveLength(1);
    expect(queued().filter((a) => a[1] === 'Purchase')).toHaveLength(1);
  });

  it('does not report a stashed order on another order’s success page', async () => {
    boot({ analytics: true, marketing: true });
    const ev = await events();
    ev.rememberPlacedOrder(ev.toPurchaseOrder(ORDER));
    ev.markPurchaseConfirmed('KJ1001');
    expect(ev.trackConfirmedPendingPurchase('KJ9999')).toBe(false);
  });

  it('without consent, sends nothing and keeps the order reportable later', async () => {
    boot();
    const ev = await events();
    expect(ev.trackPurchaseOnce(ev.toPurchaseOrder(ORDER))).toBe(false);
    expect(window.localStorage.getItem('kj_purchase_tracked_v2')).toBeNull();
  });

  it('treats only captured prepaid or confirmed COD orders as sales', async () => {
    const ev = await events();
    expect(ev.isConfirmedPurchase({ paymentStatus: 'captured', paymentMethod: 'online', status: 'confirmed' })).toBe(true);
    expect(ev.isConfirmedPurchase({ paymentStatus: 'pending', paymentMethod: 'online', status: 'pending' })).toBe(false);
    expect(ev.isConfirmedPurchase({ paymentStatus: 'failed', paymentMethod: 'online', status: 'failed' })).toBe(false);
    expect(ev.isConfirmedPurchase({ paymentStatus: 'pending', paymentMethod: 'cod', status: 'confirmed' })).toBe(true);
    expect(ev.isConfirmedPurchase({ paymentStatus: 'pending', paymentMethod: 'cod', status: 'pending' })).toBe(false);
    expect(ev.isConfirmedPurchase({ paymentStatus: 'pending', paymentMethod: 'cod', status: 'cancelled' })).toBe(false);
  });
});
