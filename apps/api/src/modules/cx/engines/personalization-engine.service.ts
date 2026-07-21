import { Injectable } from '@nestjs/common';
import { CxRepository } from '../cx.repository';
import type { CxHomepageSection } from '../cx.constants';

export interface PersonalizationContext {
  userId?: string;
  guestId?: string;
  engagementScore?: number;
  hasWishlist?: boolean;
  viewCount?: number;
  loyaltyTier?: string;
  consentPersonalization?: boolean;
}

@Injectable()
export class CxPersonalizationEngineService {
  constructor(private readonly repo: CxRepository) {}

  async resolveHomepageSections(ctx: PersonalizationContext): Promise<CxHomepageSection[]> {
    if (ctx.consentPersonalization === false) {
      return ['hero', 'trending', 'new_arrivals', 'exclusive_offers'];
    }

    const rules = await this.repo.listActiveRules('homepage_section');
    const enabled = new Set<CxHomepageSection>([
      'hero',
      'recommended_categories',
      'trending',
      'new_arrivals',
      'exclusive_offers',
      'recommended_brands',
      'recommended_collections',
    ]);

    for (const rule of rules) {
      const conditions = (rule.conditions ?? {}) as Record<string, unknown>;
      const actions = (rule.actions ?? {}) as Record<string, unknown>;
      if (!this.matches(conditions, ctx)) continue;
      if (actions.enabled === false && typeof actions.section === 'string') {
        enabled.delete(actions.section as CxHomepageSection);
      } else if (actions.enabled !== false && typeof actions.section === 'string') {
        enabled.add(actions.section as CxHomepageSection);
      }
    }

    if ((ctx.viewCount ?? 0) > 0) enabled.add('continue_shopping');
    if ((ctx.viewCount ?? 0) > 0) enabled.add('recently_viewed');
    if (ctx.hasWishlist) enabled.add('based_on_wishlist');

    return [...enabled];
  }

  async recommendationBoost(ctx: PersonalizationContext): Promise<{ preferAi: boolean; boost: number }> {
    const rules = await this.repo.listActiveRules('recommendation');
    let preferAi = false;
    let boost = 1;
    for (const rule of rules) {
      if (!this.matches((rule.conditions ?? {}) as Record<string, unknown>, ctx)) continue;
      const actions = (rule.actions ?? {}) as Record<string, unknown>;
      if (actions.preferAi) preferAi = true;
      if (typeof actions.boost === 'number') boost = Math.max(boost, actions.boost);
    }
    return { preferAi, boost };
  }

  private matches(conditions: Record<string, unknown>, ctx: PersonalizationContext): boolean {
    if (typeof conditions.minEngagementScore === 'number') {
      if ((ctx.engagementScore ?? 0) < conditions.minEngagementScore) return false;
    }
    if (conditions.hasWishlist === true && !ctx.hasWishlist) return false;
    if (typeof conditions.minViews === 'number') {
      if ((ctx.viewCount ?? 0) < conditions.minViews) return false;
    }
    if (typeof conditions.loyaltyTier === 'string') {
      if (ctx.loyaltyTier !== conditions.loyaltyTier) return false;
    }
    return true;
  }
}
