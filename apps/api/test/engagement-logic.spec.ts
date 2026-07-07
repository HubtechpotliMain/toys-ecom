import { describe, expect, it } from 'vitest';

function groupNotificationsByDay(items: Array<{ createdAt: string }>, now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const labels = new Set<string>();
  for (const item of items) {
    const d = new Date(item.createdAt);
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const diff = (start.getTime() - day.getTime()) / 86400000;
    if (diff === 0) labels.add('Today');
    else if (diff === 1) labels.add('Yesterday');
    else labels.add('Earlier');
  }
  return [...labels];
}

function canReviewProduct(hasOrder: boolean, hasExistingReview: boolean) {
  return hasOrder && !hasExistingReview;
}

function pickRecommendationBlock(context: 'pdp' | 'cart' | 'home', hasCartProduct: boolean) {
  if (context === 'pdp') return 'also_bought';
  if (context === 'cart' && hasCartProduct) return 'also_bought';
  if (context === 'cart') return 'trending';
  return 'best_sellers';
}

describe('notification grouping', () => {
  it('labels today and yesterday buckets', () => {
    const now = new Date('2026-07-07T12:00:00Z');
    const labels = groupNotificationsByDay(
      [
        { createdAt: '2026-07-07T08:00:00Z' },
        { createdAt: '2026-07-06T08:00:00Z' },
        { createdAt: '2026-07-01T08:00:00Z' },
      ],
      now,
    );
    expect(labels).toContain('Today');
    expect(labels).toContain('Yesterday');
    expect(labels).toContain('Earlier');
  });
});

describe('review eligibility', () => {
  it('requires purchase and no duplicate review', () => {
    expect(canReviewProduct(true, false)).toBe(true);
    expect(canReviewProduct(false, false)).toBe(false);
    expect(canReviewProduct(true, true)).toBe(false);
  });
});

describe('recommendation block selection', () => {
  it('prefers also_bought on PDP and cart with items', () => {
    expect(pickRecommendationBlock('pdp', false)).toBe('also_bought');
    expect(pickRecommendationBlock('cart', true)).toBe('also_bought');
    expect(pickRecommendationBlock('cart', false)).toBe('trending');
    expect(pickRecommendationBlock('home', false)).toBe('best_sellers');
  });
});
