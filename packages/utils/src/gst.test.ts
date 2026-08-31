import { describe, it, expect } from 'vitest';
import { calculateGst, calculateOrderTotals } from './gst';
import { slugify } from './slug';

describe('GST calculations', () => {
  // `amount` is tax-inclusive — tax is extracted from it, not added on top,
  // so `total` always equals the input `amount` (what the customer was
  // quoted). See calculateGst's doc comment.
  it('calculates intra-state GST correctly', () => {
    const result = calculateGst(1000, 18, false);
    expect(result.cgst).toBe(76.27);
    expect(result.sgst).toBe(76.27);
    expect(result.igst).toBe(0);
    expect(result.total).toBe(1000);
    expect(result.subtotal).toBe(847.46);
  });

  it('calculates inter-state GST correctly', () => {
    const result = calculateGst(1000, 18, true);
    expect(result.igst).toBe(152.54);
    expect(result.cgst).toBe(0);
    expect(result.total).toBe(1000);
  });
});

describe('Order totals', () => {
  it('applies discount before tax', () => {
    const result = calculateOrderTotals(
      [{ price: 500, quantity: 2, gstRate: 18 }],
      100,
      50,
    );
    expect(result.subtotal).toBe(900);
    expect(result.discount).toBe(100);
    expect(result.shipping).toBe(50);
  });
});

describe('Slugify', () => {
  it('creates URL-safe slugs', () => {
    expect(slugify('Hello World!')).toBe('hello-world');
    expect(slugify('  Toy Car & Truck  ')).toBe('toy-car-truck');
  });
});
