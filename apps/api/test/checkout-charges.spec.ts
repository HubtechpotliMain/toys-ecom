import { describe, expect, it, vi } from 'vitest';
import { CartService } from '../src/modules/cart/cart.service';
import {
  COD_HANDLING_FEE,
  DEFAULT_FREE_SHIPPING_THRESHOLD,
  STANDARD_SHIPPING_FEE,
  resolveCodFee,
  resolveStandardShipping,
} from '../src/modules/cart/shipping-rule';
import { resolveShiprocketCharges } from '../src/modules/shipping/shipment-payment';
import { buildInvoiceModel } from '../src/modules/invoices/invoice-model';

/**
 * The approved delivery / COD policy (2026-10-18), driven through the real
 * CartService.buildTotals — the single function cart preview, checkout
 * validation and order creation all price from.
 */

function service(opts: { threshold?: string | null; couponDiscount?: number } = {}) {
  const settings = {
    getSettingValue: vi.fn(async (key: string) =>
      key === 'free_shipping_threshold' ? (opts.threshold === undefined ? '300' : opts.threshold) : null,
    ),
  };
  const pricing = {
    applyCoupon: vi.fn(async () => ({ discount: String(opts.couponDiscount ?? 0) })),
  };
  const svc = new CartService(
    {} as never,
    pricing as never,
    settings as never,
    {} as never,
    {} as never,
    {} as never,
  );
  return { svc, pricing };
}

/** One cart line at a GST-inclusive selling price. */
function line(price: number, quantity = 1) {
  return {
    id: `line-${price}-${quantity}`,
    quantity,
    lineTotal: (price * quantity).toFixed(2),
    product: {
      id: 'p1',
      categoryId: 'c1',
      brandId: 'b1',
      pricing: { sellingPrice: price.toFixed(2), mrp: price.toFixed(2), gstRate: '18' },
    },
  } as never;
}

async function totalsFor(subtotal: number, paymentMethod: 'online' | 'cod', opts: Parameters<typeof service>[0] = {}) {
  const { svc } = service(opts);
  const couponCode = opts.couponDiscount ? 'SAVE50' : null;
  return svc.buildTotals([line(subtotal)], { giftWrap: false, couponCode }, 'user-1', undefined, paymentMethod);
}

describe('approved policy constants', () => {
  it('is ₹49 delivery below ₹300, free from ₹300, and +₹10 for COD', () => {
    expect(STANDARD_SHIPPING_FEE).toBe(49);
    expect(DEFAULT_FREE_SHIPPING_THRESHOLD).toBe(300);
    expect(COD_HANDLING_FEE).toBe(10);
  });

  it('charges the COD fee only for COD', () => {
    expect(resolveCodFee('cod')).toBe(10);
    expect(resolveCodFee('online')).toBe(0);
    expect(resolveCodFee(undefined)).toBe(0);
    expect(resolveCodFee('COD-but-not-really')).toBe(0);
  });

  it('puts the boundary exactly at ₹300', () => {
    expect(resolveStandardShipping(299)).toBe(49);
    expect(resolveStandardShipping(299.99)).toBe(49);
    expect(resolveStandardShipping(300)).toBe(0);
  });
});

describe('cart / checkout totals — the approved examples table', () => {
  const table: Array<[number, 'online' | 'cod', string, string, string]> = [
    //   subtotal, method,   delivery, cod fee, total
    [99, 'online', '49.00', '0.00', '148.00'],
    [299, 'online', '49.00', '0.00', '348.00'],
    [300, 'online', '0.00', '0.00', '300.00'],
    [299, 'cod', '49.00', '10.00', '358.00'],
    [300, 'cod', '0.00', '10.00', '310.00'],
    [500, 'cod', '0.00', '10.00', '510.00'],
  ];

  it.each(table)('₹%d %s → delivery ₹%s, COD ₹%s, total ₹%s', async (subtotal, method, shipping, cod, total) => {
    const t = await totalsFor(subtotal, method);
    expect(t.subtotal).toBe(subtotal.toFixed(2));
    expect(t.shipping).toBe(shipping);
    expect(t.codFee).toBe(cod);
    expect(t.grandTotal).toBe(total);
  });

  it('tells the shopper how much more unlocks free delivery', async () => {
    expect((await totalsFor(299, 'online')).amountToFreeShipping).toBe(1);
    expect((await totalsFor(99, 'online')).amountToFreeShipping).toBe(201);
    expect((await totalsFor(300, 'online')).amountToFreeShipping).toBe(0);
    expect((await totalsFor(300, 'online')).freeShippingThreshold).toBe(300);
  });

  it('prices the threshold on quantity × price (the merchandise subtotal), not one item', async () => {
    const { svc } = service();
    const t = await svc.buildTotals([line(150, 2)], { giftWrap: false }, 'user-1', undefined, 'online');
    expect(t.subtotal).toBe('300.00');
    expect(t.shipping).toBe('0.00');
  });

  it('keeps free delivery when a coupon brings the payable amount below ₹300', async () => {
    const t = await totalsFor(320, 'online', { couponDiscount: 50 });
    expect(t.couponDiscount).toBe('50.00');
    expect(t.shipping).toBe('0.00');
    expect(t.grandTotal).toBe('270.00');
  });

  it('never discounts the COD fee', async () => {
    const t = await totalsFor(320, 'cod', { couponDiscount: 50 });
    expect(t.codFee).toBe('10.00');
    expect(t.grandTotal).toBe('280.00');
  });

  it('falls back to the ₹300 default when the admin setting is missing, blank or invalid', async () => {
    // null / '' used to coerce to a ₹0 threshold — free delivery on every order.
    expect((await totalsFor(299, 'online', { threshold: null })).shipping).toBe('49.00');
    expect((await totalsFor(299, 'online', { threshold: '' })).shipping).toBe('49.00');
    expect((await totalsFor(299, 'online', { threshold: 'abc' })).shipping).toBe('49.00');
    expect((await totalsFor(300, 'online', { threshold: 'abc' })).shipping).toBe('0.00');
  });

  it('honours a deliberate admin threshold', async () => {
    expect((await totalsFor(299, 'online', { threshold: '250' })).shipping).toBe('0.00');
  });

  it('defaults to prepaid pricing when no payment method is given', async () => {
    const { svc } = service();
    const t = await svc.buildTotals([line(299)], { giftWrap: false }, 'user-1');
    expect(t.codFee).toBe('0.00');
    expect(t.grandTotal).toBe('348.00');
  });

  it('exposes the COD fee amount for labelling the payment option', async () => {
    expect((await totalsFor(299, 'online')).codHandlingFee).toBe(10);
  });
});

describe('downstream reconciliation of a COD order', () => {
  // The exact columns checkout.service.ts writes for ₹299 COD.
  const order = {
    subtotal: '299.00',
    discountAmount: '0.00',
    shippingAmount: '49.00',
    codFee: '10.00',
    taxAmount: '45.61',
    totalAmount: '358.00',
  };

  it('has the courier collect exactly the order total, with the fee in transaction_charges', () => {
    const c = resolveShiprocketCharges(order);
    expect(c.transactionCharges).toBe(10);
    expect(c.giftwrapCharges).toBe(0);
    expect(c.derivedTotal).toBe(358);
    expect(c.reconciled).toBe(true);
  });

  it('prints the COD fee on the invoice and reconciles its grand total', () => {
    const model = buildInvoiceModel({
      items: [{ productName: 'Toy', quantity: 1, unitPrice: '299.00', totalPrice: '299.00', gstRate: '18' }],
      order,
      sellerStateCode: '07',
      buyerState: 'Delhi',
    });
    expect(model.totals.codFee).toBe(10);
    expect(model.totals.grandTotal).toBe(358);
    expect(model.totals.reconciliationDelta).toBe(0);
  });

  it('leaves a prepaid order with no COD charge anywhere', () => {
    const prepaid = { ...order, codFee: '0.00', totalAmount: '348.00' };
    expect(resolveShiprocketCharges(prepaid).transactionCharges).toBe(0);
    expect(resolveShiprocketCharges(prepaid).reconciled).toBe(true);
  });
});
