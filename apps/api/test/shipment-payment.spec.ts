import { describe, expect, it } from 'vitest';
import { calculateOrderTotals, roundMoney } from '@repo/utils';
import {
  isCodOrder,
  paymentBlockReason,
  resolveShiprocketCharges,
} from '../src/modules/shipping/shipment-payment';

/** The fee cart.service.ts adds for gift wrap. Mirrored, never imported — the
 *  fix must hold for whatever the fee is, not for one magic number. */
const GIFT_WRAP_FEE = 49;

/**
 * Reproduces checkout's order row from a cart, using the SAME `calculateOrderTotals`
 * the real pricing path uses.
 *
 * This matters: the fix rests on the claim that the gift-wrap fee is inside
 * `total_amount` and inside none of the three columns Shiprocket derives from.
 * Restating that arithmetic by hand in a test would prove only that the test
 * agrees with itself, so the identity is driven through the real function.
 *
 * Mirrors cart.service.ts buildTotals + checkout.service.ts order insert.
 */
function buildOrderRow(opts: {
  lines: Array<{ price: number; quantity: number; gstRate: number }>;
  couponDiscount?: number;
  shipping?: number;
  giftWrap?: boolean;
  paymentMethod?: string;
  paymentStatus?: string;
}) {
  const couponDiscount = opts.couponDiscount ?? 0;
  const shipping = opts.shipping ?? 0;
  const giftWrapFee = opts.giftWrap ? GIFT_WRAP_FEE : 0;

  const subtotal = roundMoney(opts.lines.reduce((s, l) => s + l.price * l.quantity, 0));
  const totals = calculateOrderTotals(opts.lines, couponDiscount, 0, false);
  const grandTotal = roundMoney(totals.total + shipping + giftWrapFee);

  return {
    // Exactly the columns checkout.service.ts writes.
    subtotal: subtotal.toFixed(2),
    discountAmount: couponDiscount.toFixed(2),
    shippingAmount: shipping.toFixed(2),
    taxAmount: totals.totalTax.toFixed(2),
    totalAmount: grandTotal.toFixed(2),
    paymentMethod: opts.paymentMethod ?? 'online',
    paymentStatus: opts.paymentStatus ?? 'captured',
    // The fee the order row never records — what the whole issue turns on.
    expectedGiftWrapFee: giftWrapFee,
  };
}

const LINES = [{ price: 1121, quantity: 1, gstRate: 18 }];

describe('Issue 1 — the gift-wrap fee is absent from every stored column', () => {
  it('confirms the shortfall: the three stored columns under-declare a gift-wrapped order', () => {
    const order = buildOrderRow({ lines: LINES, giftWrap: true, paymentMethod: 'cod' });
    const legacyDerived =
      Number(order.subtotal) + Number(order.shippingAmount) - Number(order.discountAmount);
    // This is what the payload used to send. It is short by exactly the fee.
    expect(Number(order.totalAmount) - legacyDerived).toBeCloseTo(GIFT_WRAP_FEE, 2);
  });

  it('the residual it sends as giftwrap_charges IS the gift-wrap fee', () => {
    const order = buildOrderRow({ lines: LINES, giftWrap: true, paymentMethod: 'cod' });
    expect(resolveShiprocketCharges(order).giftwrapCharges).toBeCloseTo(
      order.expectedGiftWrapFee,
      2,
    );
  });
});

describe('resolveShiprocketCharges — what the courier will collect', () => {
  // TEST 6
  it('COD + gift wrap: Shiprocket derives exactly the stored order total', () => {
    const order = buildOrderRow({
      lines: LINES,
      giftWrap: true,
      shipping: 0,
      paymentMethod: 'cod',
    });
    const charges = resolveShiprocketCharges(order);
    expect(charges.derivedTotal).toBeCloseTo(Number(order.totalAmount), 2);
    expect(charges.reconciled).toBe(true);
  });

  // TEST 5 — and the no-regression guarantee for every order shipped so far.
  it('COD without gift wrap is byte-for-byte what the old payload sent', () => {
    const order = buildOrderRow({ lines: LINES, shipping: 49, paymentMethod: 'cod' });
    const charges = resolveShiprocketCharges(order);
    expect(charges.subTotal).toBe(Number(order.subtotal));
    expect(charges.shippingCharges).toBe(Number(order.shippingAmount));
    expect(charges.totalDiscount).toBe(Number(order.discountAmount));
    // The new field is 0, so the request is unchanged in effect.
    expect(charges.giftwrapCharges).toBe(0);
    expect(charges.derivedTotal).toBeCloseTo(Number(order.totalAmount), 2);
  });

  it('never inflates sub_total — the goods value stays exactly as stored', () => {
    const order = buildOrderRow({ lines: LINES, giftWrap: true, paymentMethod: 'cod' });
    expect(resolveShiprocketCharges(order).subTotal).toBe(Number(order.subtotal));
  });

  it('does not double-count: the fee appears once, in giftwrap_charges only', () => {
    const order = buildOrderRow({ lines: LINES, giftWrap: true, paymentMethod: 'cod' });
    const c = resolveShiprocketCharges(order);
    const total = Number(order.totalAmount);
    expect(c.derivedTotal).toBeCloseTo(total, 2);
    expect(c.derivedTotal).not.toBeCloseTo(total + GIFT_WRAP_FEE, 2);
  });

  // TEST 7 — the prepaid order's own total is never touched by any of this.
  it('PREPAID + gift wrap: the stored order total is unchanged and still reconciles', () => {
    const order = buildOrderRow({ lines: LINES, giftWrap: true, paymentMethod: 'online' });
    const charges = resolveShiprocketCharges(order);
    expect(order.totalAmount).toBe((1121 + GIFT_WRAP_FEE).toFixed(2));
    expect(charges.derivedTotal).toBeCloseTo(Number(order.totalAmount), 2);
  });

  it('reconciles with coupon, shipping and gift wrap combined', () => {
    const order = buildOrderRow({
      lines: [{ price: 2000, quantity: 2, gstRate: 18 }],
      couponDiscount: 300,
      shipping: 49,
      giftWrap: true,
      paymentMethod: 'cod',
    });
    const charges = resolveShiprocketCharges(order);
    expect(charges.derivedTotal).toBeCloseTo(Number(order.totalAmount), 2);
    expect(charges.giftwrapCharges).toBeCloseTo(GIFT_WRAP_FEE, 2);
  });

  it('refuses to invent a charge from a negative residual, and flags it', () => {
    // Cannot arise from the normal path; guards the clamp if one ever does.
    const charges = resolveShiprocketCharges({
      subtotal: '1000',
      shippingAmount: '0',
      discountAmount: '0',
      totalAmount: '900',
    });
    expect(charges.giftwrapCharges).toBe(0);
    expect(charges.reconciled).toBe(false);
  });

  it('treats missing/blank money columns as zero rather than NaN', () => {
    const charges = resolveShiprocketCharges({ subtotal: '500', totalAmount: '500' });
    expect(charges.derivedTotal).toBe(500);
    expect(charges.reconciled).toBe(true);
  });
});

describe('Issue 2 — payment gate on shipment creation', () => {
  // TEST 1
  it('allows PREPAID + captured', () => {
    expect(paymentBlockReason({ paymentMethod: 'online', paymentStatus: 'captured' })).toBeNull();
  });

  // TEST 2
  it('blocks PREPAID + failed', () => {
    const block = paymentBlockReason({ paymentMethod: 'online', paymentStatus: 'failed' });
    expect(block?.code).toBe('PAYMENT_NOT_CAPTURED');
    expect(block?.message).toContain('the payment failed');
  });

  // TEST 3
  it('blocks PREPAID + pending', () => {
    expect(paymentBlockReason({ paymentMethod: 'online', paymentStatus: 'pending' })).not.toBeNull();
  });

  it('blocks PREPAID + authorized — held is not captured', () => {
    const block = paymentBlockReason({ paymentMethod: 'online', paymentStatus: 'authorized' });
    expect(block?.message).toContain('not yet captured');
  });

  it('blocks PREPAID + refunded', () => {
    expect(paymentBlockReason({ paymentMethod: 'online', paymentStatus: 'refunded' })).not.toBeNull();
  });

  // TEST 4 — the rule that would break the business if it were wrong.
  it('never blocks COD, whatever its payment status', () => {
    for (const status of ['pending', 'authorized', 'captured', 'failed', 'refunded', '', null]) {
      expect(paymentBlockReason({ paymentMethod: 'cod', paymentStatus: status })).toBeNull();
    }
  });

  it('treats a missing payment method as prepaid — the stricter direction', () => {
    expect(paymentBlockReason({ paymentStatus: 'pending' })).not.toBeNull();
    expect(paymentBlockReason({ paymentStatus: 'captured' })).toBeNull();
  });

  it('is tolerant of case and whitespace in the stored values', () => {
    expect(paymentBlockReason({ paymentMethod: ' COD ', paymentStatus: 'pending' })).toBeNull();
    expect(paymentBlockReason({ paymentMethod: 'online', paymentStatus: ' Captured ' })).toBeNull();
  });

  it('gives the admin an actionable message, not a status code', () => {
    const block = paymentBlockReason({ paymentMethod: 'online', paymentStatus: 'pending' })!;
    expect(block.message).toContain('cannot be shipped yet');
    expect(block.message).toMatch(/capture the payment/i);
  });

  it('identifies COD orders by the stored column value', () => {
    expect(isCodOrder({ paymentMethod: 'cod' })).toBe(true);
    expect(isCodOrder({ paymentMethod: 'online' })).toBe(false);
    expect(isCodOrder({})).toBe(false);
  });
});
