import { describe, expect, it } from 'vitest';

const TIER_THRESHOLDS = { member: 0, gold: 500, platinum: 2000 };

function tierForLifetime(lifetimeEarned: number): string {
  if (lifetimeEarned >= TIER_THRESHOLDS.platinum) return 'platinum';
  if (lifetimeEarned >= TIER_THRESHOLDS.gold) return 'gold';
  return 'member';
}

function earnPoints(orderTotal: string): number {
  return Math.floor(parseFloat(orderTotal) / 100);
}

describe('loyalty earn', () => {
  it('awards floor(total/100) points', () => {
    expect(earnPoints('999.00')).toBe(9);
    expect(earnPoints('50.00')).toBe(0);
    expect(earnPoints('1500.00')).toBe(15);
  });

  it('assigns tiers by lifetime earned', () => {
    expect(tierForLifetime(0)).toBe('member');
    expect(tierForLifetime(500)).toBe('gold');
    expect(tierForLifetime(2000)).toBe('platinum');
  });
});

describe('cancel order guards', () => {
  function canCancel(status: string, fulfillmentStatus: string) {
    return ['pending', 'confirmed'].includes(status) && fulfillmentStatus === 'unfulfilled';
  }

  it('allows cancel for pending unfulfilled', () => {
    expect(canCancel('pending', 'unfulfilled')).toBe(true);
    expect(canCancel('confirmed', 'unfulfilled')).toBe(true);
  });

  it('blocks cancel when shipped', () => {
    expect(canCancel('confirmed', 'shipped')).toBe(false);
    expect(canCancel('shipped', 'shipped')).toBe(false);
  });
});
