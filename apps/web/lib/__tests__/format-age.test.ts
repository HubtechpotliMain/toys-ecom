import { describe, expect, it } from 'vitest';
import { formatAgeRangeMonths } from '../format-age';

// Age bounds are months (products.age_min/age_max). These are the seven
// storefront bands plus the edge shapes the card/PDP can receive.
describe('formatAgeRangeMonths', () => {
  it('renders the seeded bands in years on cards', () => {
    expect(formatAgeRangeMonths(36, 60)).toBe('Ages 3–5');
    expect(formatAgeRangeMonths(60, 96)).toBe('Ages 5–8');
    expect(formatAgeRangeMonths(96, 144)).toBe('Ages 8–12');
    expect(formatAgeRangeMonths(156, 216)).toBe('Ages 13–18');
  });
  it('keeps the infant band in months and treats 999 as open-ended', () => {
    expect(formatAgeRangeMonths(0, 12)).toBe('Ages 0–12 months');
    expect(formatAgeRangeMonths(216, 999)).toBe('Ages 18+');
  });
  it('handles a product spanning infant to preschool and half-open bounds', () => {
    expect(formatAgeRangeMonths(0, 60)).toBe('Ages 0 months–5');
    expect(formatAgeRangeMonths(36, null)).toBe('Ages 3+');
    expect(formatAgeRangeMonths(null, 60)).toBe('Ages up to 5');
    expect(formatAgeRangeMonths(null, null)).toBeNull();
  });
  it('uses the PDP style', () => {
    expect(formatAgeRangeMonths(36, 60, { style: 'pdp' })).toBe('3–5 Years');
    expect(formatAgeRangeMonths(0, 12, { style: 'pdp' })).toBe('0–12 Months');
    expect(formatAgeRangeMonths(216, 999, { style: 'pdp' })).toBe('18+ Years');
  });
});
