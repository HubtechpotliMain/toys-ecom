import { discountPercent, formatMoney, parseMoney } from '../money';

describe('money', () => {
  it('parses decimal strings from the API', () => {
    expect(parseMoney('1499.00')).toBe(1499);
    expect(parseMoney('0')).toBe(0);
    expect(parseMoney(null)).toBe(0);
    expect(parseMoney('abc')).toBe(0);
  });

  it('formats whole rupees without paise and keeps paise when present', () => {
    expect(formatMoney('1499.00')).toMatch(/1,499/);
    expect(formatMoney('1499.00')).not.toMatch(/\.00/);
    expect(formatMoney('99.50')).toMatch(/99\.50/);
  });

  it('computes discount only when MRP is higher', () => {
    expect(discountPercent('750', '1000')).toBe(25);
    expect(discountPercent('1000', '1000')).toBeNull();
    expect(discountPercent('1000', null)).toBeNull();
  });
});
