import { describe, expect, it } from 'vitest';
import { merchantAgeGroup, merchantShipping } from '../seo/merchant-feed';

describe('merchantAgeGroup (ages stored in months)', () => {
  it("maps the minimum age to Google's buckets", () => {
    expect(merchantAgeGroup(0)).toBe('newborn');
    expect(merchantAgeGroup(6)).toBe('infant');
    expect(merchantAgeGroup(12)).toBe('toddler');
    expect(merchantAgeGroup(36)).toBe('toddler');
    expect(merchantAgeGroup(60)).toBe('kids');
    expect(merchantAgeGroup(96)).toBe('kids');
    expect(merchantAgeGroup(156)).toBe('adult');
  });

  it('omits the field when no age is stored', () => {
    expect(merchantAgeGroup(null)).toBeNull();
    expect(merchantAgeGroup(undefined)).toBeNull();
  });

  it('omits the field when the name contradicts the stored age (live: toddler toy stored as 216 months+)', () => {
    expect(merchantAgeGroup(216, 'Friction Turtle Toy for Toddlers – Push and Go Crawling Pet')).toBeNull();
    expect(merchantAgeGroup(36, 'Musical Baby Walker with Multi-Function Activity Panel')).toBeNull();
    expect(merchantAgeGroup(12, 'Musical Baby Walker')).toBe('toddler');
    expect(merchantAgeGroup(96, 'Babylon Castle Puzzle')).toBe('kids');
  });
});

describe('merchantShipping (shipping-rule.ts: under ₹300 → ₹49, else free)', () => {
  it('charges ₹49 below the threshold and nothing from ₹300', () => {
    expect(merchantShipping('289.00')).toBe(
      '<g:shipping><g:country>IN</g:country><g:price>49.00 INR</g:price></g:shipping>',
    );
    expect(merchantShipping('300.00')).toContain('<g:price>0.00 INR</g:price>');
    expect(merchantShipping(1299)).toContain('<g:price>0.00 INR</g:price>');
  });

  it('emits nothing for a missing or invalid price', () => {
    expect(merchantShipping(null)).toBeNull();
    expect(merchantShipping('abc')).toBeNull();
    expect(merchantShipping(0)).toBeNull();
  });
});
