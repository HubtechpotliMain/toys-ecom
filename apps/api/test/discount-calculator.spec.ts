import { describe, expect, it } from 'vitest';
import { DiscountCalculatorService } from '../src/modules/marketing/engines/discount-calculator.service';

describe('DiscountCalculatorService', () => {
  const calc = new DiscountCalculatorService();

  it('calculates percentage discount', () => {
    const result = calc.calculate(
      { type: 'percentage', value: '10' },
      { subtotal: 1000, lineItems: [] },
    );
    expect(result.discount).toBe(100);
    expect(result.freeShipping).toBe(false);
  });

  it('respects max discount cap', () => {
    const result = calc.calculate(
      { type: 'percentage', value: '50', maxDiscount: '200' },
      { subtotal: 1000, lineItems: [] },
    );
    expect(result.discount).toBe(200);
  });

  it('calculates fixed discount', () => {
    const result = calc.calculate(
      { type: 'fixed', value: '150' },
      { subtotal: 1000, lineItems: [] },
    );
    expect(result.discount).toBe(150);
  });

  it('caps fixed discount at subtotal', () => {
    const result = calc.calculate(
      { type: 'fixed', value: '500' },
      { subtotal: 300, lineItems: [] },
    );
    expect(result.discount).toBe(300);
  });

  it('applies free shipping', () => {
    const result = calc.calculate(
      { type: 'free_shipping', value: '0' },
      { subtotal: 500, lineItems: [] },
    );
    expect(result.freeShipping).toBe(true);
    expect(result.discount).toBe(0);
  });

  it('calculates buy X get Y discount', () => {
    const result = calc.calculate(
      { type: 'buy_x_get_y', value: '0', buyX: 2, getY: 1 },
      {
        subtotal: 900,
        lineItems: [{ productId: 'a', price: '300', quantity: 3 }],
      },
    );
    expect(result.discount).toBe(300);
  });

  it('filters eligible items by product applicability', () => {
    const items = calc.filterEligibleItems(
      [
        { productId: 'p1', price: '100', quantity: 1 },
        { productId: 'p2', price: '200', quantity: 1 },
      ],
      [{ entityType: 'product', entityId: 'p1' }],
    );
    expect(items).toHaveLength(1);
    expect(items[0]?.productId).toBe('p1');
  });

  it('returns all items when no applicability rules', () => {
    const items = calc.filterEligibleItems(
      [{ productId: 'p1', price: '100', quantity: 1 }],
      [],
    );
    expect(items).toHaveLength(1);
  });
});
