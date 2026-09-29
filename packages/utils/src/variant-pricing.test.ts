import { describe, it, expect } from 'vitest';
import { resolveVariantPricing } from './variant-pricing';

/**
 * Cases drawn from the live "Die Cast Pickup Truck & Camper" product, whose
 * four variants covered every branch of this at once:
 *
 *   DEFAULT      price 1522  mrp 1999  compare_at 1699
 *   BLACK-1      price 1522  mrp null  compare_at null   ← showed no MRP at all
 *   MINT-GREEN-2 price 1522  mrp 2698  compare_at null
 *   SILVER-WHITE price 1540  mrp 1999  compare_at null
 *
 * The product page auto-selects BLACK-1, so the shopper saw a bare ₹1,522 with
 * no saving while three of its siblings had an MRP.
 */

const productFallback = { basePrice: '1522.00', mrp: '1999.00', compareAtPrice: '1699.00' };

describe('resolveVariantPricing', () => {
  it('uses the variant’s own MRP when it has one', () => {
    const r = resolveVariantPricing({ price: '1522.00', mrp: '2698.00' }, productFallback);
    expect(r).toMatchObject({
      sellingPrice: '1522.00',
      mrp: '2698.00',
      mrpInherited: false,
      discountPercent: 44,
    });
  });

  it('inherits the product default when the variant has no MRP', () => {
    // BLACK-1: this is the case that rendered as selling-price-only.
    const r = resolveVariantPricing(
      { price: '1522.00', mrp: null, compareAtPrice: null },
      productFallback,
    );
    expect(r).toMatchObject({ mrp: '1999.00', mrpInherited: true, discountPercent: 24 });
  });

  it('prefers mrp over the legacy compare_at column', () => {
    // DEFAULT carries both. 1999 is the MRP; 1699 is the stale legacy value.
    const r = resolveVariantPricing(
      { price: '1522.00', mrp: '1999.00', compareAtPrice: '1699.00' },
      productFallback,
    );
    expect(r.mrp).toBe('1999.00');
    expect(r.discountPercent).toBe(24);
  });

  it('falls back to compare_at for rows written before the mrp column existed', () => {
    const r = resolveVariantPricing({ price: '499.00', mrp: null, compareAtPrice: '800.00' }, {});
    expect(r).toMatchObject({ mrp: '800.00', mrpInherited: false });
  });

  it('never inherits an MRP that is not above this variant’s selling price', () => {
    // A ₹1,540 variant must not borrow a ₹1,499 product MRP — that would
    // render a negative discount.
    const r = resolveVariantPricing({ price: '1540.00' }, { mrp: '1499.00' });
    expect(r.mrp).toBeNull();
    expect(r.discountPercent).toBeNull();
  });

  it('shows no saving when the variant’s own MRP equals or undercuts its price', () => {
    expect(resolveVariantPricing({ price: '1000', mrp: '1000' }, productFallback).mrp).toBeNull();
    expect(resolveVariantPricing({ price: '1000', mrp: '900' }, productFallback).mrp).toBeNull();
  });

  it('does not silently substitute the product MRP for a deliberately low variant MRP', () => {
    // The variant HAS an MRP; it just is not a saving. Borrowing the product's
    // ₹1,999 here would advertise a discount the operator never set.
    const r = resolveVariantPricing({ price: '1000', mrp: '900' }, productFallback);
    expect(r.mrp).toBeNull();
    expect(r.mrpInherited).toBe(false);
  });

  it('falls back to the product base price when the variant has no price', () => {
    const r = resolveVariantPricing({ price: null, mrp: '2000' }, productFallback);
    expect(r.sellingPrice).toBe('1522.00');
    expect(r.mrp).toBe('2000.00');
  });

  it('tolerates empty strings, whitespace, NaN, zero and negatives', () => {
    for (const bad of ['', '   ', 'abc', '0', '-5', null, undefined]) {
      const r = resolveVariantPricing({ price: '1000', mrp: bad }, {});
      expect(r.mrp, `expected no MRP for ${JSON.stringify(bad)}`).toBeNull();
      expect(r.sellingPrice).toBe('1000.00');
    }
  });

  it('accepts numbers as well as decimal strings, and always emits 2dp strings', () => {
    const r = resolveVariantPricing({ price: 1499.5, mrp: 1999.456 }, {});
    expect(r.sellingPrice).toBe('1499.50');
    expect(r.mrp).toBe('1999.46');
    expect(typeof r.mrp).toBe('string');
  });

  it('returns a usable result for a product with no pricing anywhere', () => {
    const r = resolveVariantPricing({}, {});
    expect(r).toMatchObject({ sellingPrice: '0.00', mrp: null, discountPercent: null });
  });

  it('rounds the discount to a whole percent and drops a 0% badge', () => {
    expect(resolveVariantPricing({ price: '999', mrp: '1000' }, {}).discountPercent).toBeNull();
    expect(resolveVariantPricing({ price: '750', mrp: '1000' }, {}).discountPercent).toBe(25);
  });
});
