import { describe, it, expect } from 'vitest';
import { calculateGst, calculateOrderTotals } from './gst';
import { slugify } from './slug';

describe('GST calculations', () => {
  it('calculates intra-state GST correctly', () => {
    const result = calculateGst(1000, 18, false);
    expect(result.cgst).toBe(90);
    expect(result.sgst).toBe(90);
    expect(result.igst).toBe(0);
    expect(result.total).toBe(1180);
  });

  it('calculates inter-state GST correctly', () => {
    const result = calculateGst(1000, 18, true);
    expect(result.igst).toBe(180);
    expect(result.cgst).toBe(0);
    expect(result.total).toBe(1180);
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
