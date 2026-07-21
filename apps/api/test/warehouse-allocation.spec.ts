import { describe, expect, it } from 'vitest';

/** Mirror of WarehouseAllocationService scoring for unit tests */
function scoreWarehouse(input: {
  stockCoverage: number;
  priority: number;
  isDefault: boolean;
  cityMatch: boolean;
  stateMatch: boolean;
  canFulfillAll: boolean;
}) {
  let score = input.stockCoverage * 100;
  score += Math.max(0, 20 - input.priority);
  if (input.isDefault) score += 15;
  if (input.cityMatch) score += 25;
  else if (input.stateMatch) score += 10;
  if (!input.canFulfillAll) score -= 50;
  return score;
}

describe('warehouse allocation scoring', () => {
  it('prefers full stock coverage', () => {
    const full = scoreWarehouse({
      stockCoverage: 1,
      priority: 0,
      isDefault: false,
      cityMatch: false,
      stateMatch: false,
      canFulfillAll: true,
    });
    const partial = scoreWarehouse({
      stockCoverage: 0.5,
      priority: 0,
      isDefault: true,
      cityMatch: true,
      stateMatch: true,
      canFulfillAll: false,
    });
    expect(full).toBeGreaterThan(partial);
  });

  it('boosts city match and default warehouse', () => {
    const local = scoreWarehouse({
      stockCoverage: 1,
      priority: 5,
      isDefault: true,
      cityMatch: true,
      stateMatch: false,
      canFulfillAll: true,
    });
    const remote = scoreWarehouse({
      stockCoverage: 1,
      priority: 5,
      isDefault: false,
      cityMatch: false,
      stateMatch: false,
      canFulfillAll: true,
    });
    expect(local).toBeGreaterThan(remote);
  });
});
