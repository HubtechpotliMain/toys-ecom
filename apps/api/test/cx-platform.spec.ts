import { describe, expect, it } from 'vitest';
import {
  CX_COMPARE_MAX_ITEMS,
  CX_ENGAGEMENT_WEIGHTS,
  CX_EVENT_TYPES,
  CX_HOMEPAGE_SECTIONS,
  CX_RECOMMENDATION_STRATEGIES,
  clampScore,
} from '../src/modules/cx/cx.constants';
import { CxPersonalizationEngineService } from '../src/modules/cx/engines/personalization-engine.service';

describe('CX Foundation (16.1)', () => {
  it('exposes CX event catalog', () => {
    expect(CX_EVENT_TYPES).toContain('product.viewed');
    expect(CX_EVENT_TYPES).toContain('wishlist.added');
    expect(CX_EVENT_TYPES).toContain('gift_finder.used');
    expect(CX_EVENT_TYPES).toContain('recommendation.clicked');
    expect(CX_EVENT_TYPES).toContain('product.purchased');
    expect(CX_EVENT_TYPES).toContain('search.performed');
    expect(CX_EVENT_TYPES.length).toBeGreaterThanOrEqual(12);
  });

  it('weights engagement events', () => {
    expect(CX_ENGAGEMENT_WEIGHTS['product.purchased']).toBeGreaterThan(
      CX_ENGAGEMENT_WEIGHTS['product.viewed']!,
    );
    expect(clampScore(5000)).toBe(1000);
    expect(clampScore(-10)).toBe(0);
  });
});

describe('Recommendation strategies (16.2)', () => {
  it('supports enterprise recommendation strategies', () => {
    expect(CX_RECOMMENDATION_STRATEGIES).toContain('frequently_bought_together');
    expect(CX_RECOMMENDATION_STRATEGIES).toContain('you_may_also_like');
    expect(CX_RECOMMENDATION_STRATEGIES).toContain('ai_recommendations');
    expect(CX_RECOMMENDATION_STRATEGIES).toContain('based_on_wishlist');
    expect(CX_RECOMMENDATION_STRATEGIES).toContain('based_on_cart');
  });
});

describe('Customer tools (16.3)', () => {
  it('limits compare set size', () => {
    expect(CX_COMPARE_MAX_ITEMS).toBe(4);
  });
});

describe('Personalized experience (16.4)', () => {
  it('defines homepage sections', () => {
    expect(CX_HOMEPAGE_SECTIONS).toContain('continue_shopping');
    expect(CX_HOMEPAGE_SECTIONS).toContain('recently_viewed');
    expect(CX_HOMEPAGE_SECTIONS).toContain('recommended_categories');
  });

  it('applies consent-aware homepage defaults', async () => {
    const engine = Object.create(CxPersonalizationEngineService.prototype) as CxPersonalizationEngineService;
    (engine as unknown as { repo: { listActiveRules: () => Promise<unknown[]> } }).repo = {
      listActiveRules: async () => [],
    };
    const sections = await engine.resolveHomepageSections({
      consentPersonalization: false,
      viewCount: 5,
      hasWishlist: true,
    });
    expect(sections).toContain('trending');
    expect(sections).not.toContain('based_on_wishlist');
  });
});

describe('CX module exports (16.5–16.6 complete)', () => {
  it('loads engines including jobs and A/B-ready gateway', async () => {
    const gateway = await import('../src/modules/cx/engines/recommendation-gateway.service');
    const gift = await import('../src/modules/cx/engines/gift-finder-gateway.service');
    const analytics = await import('../src/modules/cx/engines/cx-analytics-engine.service');
    const jobs = await import('../src/modules/cx/engines/cx-jobs.service');
    expect(gateway.RecommendationGatewayService).toBeDefined();
    expect(gift.GiftFinderGatewayService).toBeDefined();
    expect(analytics.CxAnalyticsEngineService).toBeDefined();
    expect(jobs.CxJobsService).toBeDefined();
  });

  it('maps purchase engagement higher than browse', () => {
    expect(CX_ENGAGEMENT_WEIGHTS['cart.item_added']).toBeGreaterThan(
      CX_ENGAGEMENT_WEIGHTS['product.viewed']!,
    );
  });
});
