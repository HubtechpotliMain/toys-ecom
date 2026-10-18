import { describe, expect, it } from 'vitest';
import { qualifiesForFreeDelivery, resolveDispatch, type ProductCardProduct } from './types';
import { parseFreeDeliveryThreshold } from '@/lib/delivery-policy';

function card(sellingPrice: string, extra: Partial<ProductCardProduct> = {}): ProductCardProduct {
  return {
    id: 'p1',
    slug: 'toy',
    name: 'Toy',
    inStock: true,
    pricing: { sellingPrice, mrp: sellingPrice, currency: 'INR' },
    ...extra,
  } as unknown as ProductCardProduct;
}

describe('product card delivery claims', () => {
  it('only claims free delivery when the product alone meets the ₹300 threshold', () => {
    expect(qualifiesForFreeDelivery(card('99.00'), 300)).toBe(false);
    expect(qualifiesForFreeDelivery(card('299.00'), 300)).toBe(false);
    expect(qualifiesForFreeDelivery(card('300.00'), 300)).toBe(true);
    expect(qualifiesForFreeDelivery(card('1499.00'), 300)).toBe(true);
  });

  it('makes no claim when the threshold could not be read', () => {
    expect(qualifiesForFreeDelivery(card('1499.00'), null)).toBe(false);
  });

  it('respects an explicit per-product flag either way', () => {
    expect(qualifiesForFreeDelivery(card('99.00', { freeDelivery: true }), 300)).toBe(true);
    expect(qualifiesForFreeDelivery(card('999.00', { freeDelivery: false }), 300)).toBe(false);
  });

  it('no longer promises next-day dispatch it has no data for', () => {
    const d = resolveDispatch(card('499.00'), 300);
    expect(d.label).toBe('In stock');
    expect(d.label).not.toMatch(/tomorrow/i);
    expect(d.freeDelivery).toBe(true);
  });

  it('uses a real dispatch ETA when the product carries one', () => {
    expect(resolveDispatch(card('499.00', { dispatchEta: 'Today' }), 300).label).toBe('Today');
  });

  it('never claims free delivery on a sold-out card', () => {
    const d = resolveDispatch(card('999.00', { inStock: false }), 300);
    expect(d.tone).toBe('oos');
    expect(d.freeDelivery).toBe(false);
  });
});

describe('free-delivery threshold setting', () => {
  it('parses a real number and refuses anything else', () => {
    expect(parseFreeDeliveryThreshold('300')).toBe(300);
    expect(parseFreeDeliveryThreshold('0')).toBe(0);
    expect(parseFreeDeliveryThreshold('')).toBeNull();
    expect(parseFreeDeliveryThreshold(undefined)).toBeNull();
    expect(parseFreeDeliveryThreshold('abc')).toBeNull();
    expect(parseFreeDeliveryThreshold('-5')).toBeNull();
  });
});
