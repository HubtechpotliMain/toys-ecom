import { describe, it, expect } from 'vitest';
import { calculateGst } from '@repo/utils';

/**
 * GST is INCLUSIVE: `amount` is the customer-facing selling price and tax is
 * extracted from it, so `total` always equals `amount`. See the contract on
 * calculateGst in packages/utils/src/gst.ts.
 *
 * This suite previously asserted the opposite — that 1000 at 18% became 1180 —
 * which was the behaviour before the switch to inclusive pricing. It was never
 * updated, so CI failed on every commit while local runs passed against a
 * stale packages/utils/dist. That permanently-red CI is what stopped Railway
 * from auto-deploying.
 */
describe('GST calculation', () => {
  it('extracts tax from an inclusive price rather than adding it on top', () => {
    const result = calculateGst(1000, 18, false);
    // What the customer is quoted is exactly what they pay.
    expect(result.total).toBe(1000);
    // 1000 - 1000/1.18 = 152.54 of tax inside that price.
    expect(result.totalTax).toBe(152.54);
    expect(result.subtotal).toBe(847.46);
  });

  it('splits intra-state tax evenly across CGST and SGST', () => {
    const result = calculateGst(1000, 18, false);
    expect(result.cgst).toBe(76.27);
    expect(result.sgst).toBe(76.27);
    expect(result.igst).toBe(0);
  });

  it('puts the whole tax in IGST for inter-state orders', () => {
    const result = calculateGst(1000, 18, true);
    expect(result.igst).toBe(152.54);
    expect(result.cgst).toBe(0);
    expect(result.sgst).toBe(0);
    expect(result.total).toBe(1000);
  });

  it('never charges more than the price shown on the product page', () => {
    for (const price of [99, 299, 1499, 4999]) {
      expect(calculateGst(price, 18, false).total).toBe(price);
    }
  });
});

describe('API response envelope', () => {
  it('validates success response shape', () => {
    const response = { success: true, data: { status: 'ok' }, error: null };
    expect(response.success).toBe(true);
    expect(response.data).toHaveProperty('status');
  });
});
