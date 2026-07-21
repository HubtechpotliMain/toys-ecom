import { describe, expect, it } from 'vitest';
import { resolveStockDelta } from '../src/modules/wms/stock-movement/stock-movement.utils';

describe('resolveStockDelta', () => {
  it('increases available on receive', () => {
    expect(resolveStockDelta('receive', 'available', 10)).toBe(10);
  });

  it('decreases available on sale', () => {
    expect(resolveStockDelta('sale', 'available', 5)).toBe(-5);
  });

  it('increases reserved on reserve', () => {
    expect(resolveStockDelta('reserve', 'reserved', 3)).toBe(3);
  });

  it('decreases reserved on release', () => {
    expect(resolveStockDelta('release', 'reserved', 2)).toBe(-2);
  });

  it('allows signed adjustment quantity', () => {
    expect(resolveStockDelta('adjustment', 'available', -4)).toBe(-4);
    expect(resolveStockDelta('manual_adjustment', 'available', 7)).toBe(7);
  });

  it('moves transit stock on transfer_out', () => {
    expect(resolveStockDelta('transfer_out', 'transit', 8)).toBe(8);
    expect(resolveStockDelta('transfer_in', 'transit', 8)).toBe(-8);
  });
});
