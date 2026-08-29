import { Injectable, Logger, Optional } from '@nestjs/common';
import type { RecommendationBlock } from '@repo/types';
import { RecommendationsService } from '../../recommendations/recommendations.service';
import { AiGatewayService } from '../../ai/gateway/ai-gateway.service';
import { AbTestEngineService } from '../../marketing/engines/ab-test-engine.service';
import { RedisService } from '../../../redis/redis.module';
import { CACHE_TTL } from '../../../common/constants';
import { CxRepository } from '../cx.repository';
import { ProfileEngineService } from './profile-engine.service';
import { CxPersonalizationEngineService } from './personalization-engine.service';
import type { CxRecommendationStrategy } from '../cx.constants';

const CX_AB_TEST_SLUG = 'cx-recommendation-strategy';

/**
 * Recommendation Gateway — does NOT query Products module directly.
 * Event/rollup + AI + Marketing A/B assignment.
 */
@Injectable()
export class RecommendationGatewayService {
  private readonly logger = new Logger(RecommendationGatewayService.name);

  constructor(
    private readonly recommendations: RecommendationsService,
    private readonly ai: AiGatewayService,
    private readonly redis: RedisService,
    private readonly repo: CxRepository,
    private readonly profiles: ProfileEngineService,
    private readonly personalization: CxPersonalizationEngineService,
    @Optional() private readonly abTests?: AbTestEngineService,
  ) {}

  private mapStrategy(strategy: string): RecommendationBlock {
    const aliases: Record<string, RecommendationBlock> = {
      you_may_also_like: 'related',
      based_on_wishlist: 'related',
      based_on_cart: 'also_bought',
      based_on_search: 'trending',
      ai_recommendations: 'featured',
      seasonal: 'festival_picks',
      budget_picks: 'discounted',
      premium_picks: 'featured',
      learning_toys: 'featured',
      stem: 'featured',
      age_based: 'same_age',
    };
    return (aliases[strategy] ?? strategy) as RecommendationBlock;
  }

  /**
   * The personalization/profile/AI layers below all read from the CX
   * platform tables (cx_customer_profiles, cx_experience_rules, ...) — the
   * exact tables a prior wave found could be "marked applied in
   * __drizzle_migrations but not actually present" on a given production
   * DB (migration 0042; see PRODUCTION_AUDIT_PROGRESS.md). A recommendation
   * rail is non-critical UX (unlike checkout/orders) — it should never 500
   * the page or spam the console; on any failure here, log the real cause
   * and fall back to the plain, personalization-free recommendation query
   * (RecommendationsService.getBlock), which only touches core catalog
   * tables that are known-good. Only if even that fails do we return an
   * empty rail instead of throwing.
   */
  async getRecommendations(
    strategy: CxRecommendationStrategy | string,
    opts: {
      productId?: string;
      userId?: string;
      guestId?: string;
      brandId?: string;
      limit?: number;
      cartProductIds?: string[];
      searchQuery?: string;
      surface?: string;
    } = {},
  ) {
    try {
      return await this.getRecommendationsUnsafe(strategy, opts);
    } catch (err) {
      this.logger.error(
        `getRecommendations(${strategy}) failed, falling back to plain catalog recommendations: ${String(err)}`,
        (err as { cause?: unknown })?.cause ? String((err as { cause?: unknown }).cause) : undefined,
      );
      try {
        const block = this.mapStrategy(strategy);
        const result = await this.recommendations.getBlock(block, {
          productId: opts.productId,
          userId: opts.userId,
          guestId: opts.guestId,
          limit: opts.limit ?? 8,
        });
        return {
          block: strategy,
          products: result.products,
          source: 'fallback_no_personalization',
          boost: 1,
          abVariant: null,
          brandId: opts.brandId ?? null,
        };
      } catch (fallbackErr) {
        this.logger.error(`Fallback recommendations also failed for ${strategy}: ${String(fallbackErr)}`);
        return { block: strategy, products: [], source: 'error', boost: 1, abVariant: null, brandId: opts.brandId ?? null };
      }
    }
  }

  private async getRecommendationsUnsafe(
    strategy: CxRecommendationStrategy | string,
    opts: {
      productId?: string;
      userId?: string;
      guestId?: string;
      brandId?: string;
      limit?: number;
      cartProductIds?: string[];
      searchQuery?: string;
      surface?: string;
    },
  ) {
    const limit = opts.limit ?? 8;
    const cacheKey = `cx:rec:${strategy}:${opts.brandId ?? 'all'}:${opts.productId ?? 'none'}:${opts.userId ?? opts.guestId ?? 'anon'}:${limit}`;
    const cached = await this.redis.getJson<{
      block: string;
      products: unknown[];
      source: string;
      abVariant?: string | null;
    }>(cacheKey);
    if (cached) return cached;

    const profile = await this.profiles.getOrCreateProfile(opts.userId, opts.guestId);
    if (opts.brandId && profile) {
      await this.repo.upsertProfile({
        userId: opts.userId,
        guestId: opts.guestId,
        metadata: { ...(profile.metadata as Record<string, unknown>), lastBrandId: opts.brandId },
      });
    }

    let boost = await this.personalization.recommendationBoost({
      userId: opts.userId,
      guestId: opts.guestId,
      engagementScore: profile?.engagementScore,
      consentPersonalization: profile?.consentPersonalization,
    });

    let abVariant: string | null = null;
    let resolvedStrategy = strategy;

    if (opts.userId && this.abTests) {
      const assignment = await this.abTests.assignVariant(CX_AB_TEST_SLUG, opts.userId);
      if (assignment) {
        abVariant = assignment.variantName;
        const config = (assignment.config ?? {}) as Record<string, unknown>;
        if (config.preferAi) boost = { ...boost, preferAi: true };
        if (typeof config.strategyBoost === 'string' && strategy === 'trending') {
          resolvedStrategy = config.strategyBoost;
        }
      }
    }

    let seedProductId = opts.productId;
    if (strategy === 'based_on_cart' && opts.cartProductIds?.length && !seedProductId) {
      seedProductId = opts.cartProductIds[0];
    }

    if ((resolvedStrategy === 'ai_recommendations' || boost.preferAi) && opts.userId) {
      try {
        await this.ai.complete({
          module: 'cx',
          feature: 'cross_sell',
          promptSlug: 'cx.cross_sell',
          variables: {
            strategy: resolvedStrategy,
            preferredCategories: JSON.stringify(profile?.preferredCategoryIds ?? []),
            preferredBrands: JSON.stringify(
              opts.brandId
                ? [opts.brandId, ...(profile?.preferredBrandIds as string[] ?? [])]
                : (profile?.preferredBrandIds ?? []),
            ),
            ageGroups: JSON.stringify(profile?.ageGroups ?? []),
            searchQuery: opts.searchQuery ?? '',
          },
          userId: opts.userId,
          responseFormat: 'json',
        });
      } catch {
        // AI optional
      }
    }

    const block = this.mapStrategy(resolvedStrategy);
    const result = await this.recommendations.getBlock(block, {
      productId: seedProductId,
      userId: opts.userId,
      guestId: opts.guestId,
      limit,
    });

    let products = result.products as Array<{ id?: string; brandName?: string | null }>;
    // Soft brand preference filter when brandId scoped (multi-brand ready)
    if (opts.brandId && products.length > 2) {
      const preferred = (profile?.preferredBrandIds as string[]) ?? [];
      if (preferred.includes(opts.brandId)) {
        // keep order; brand scoping already influenced AI variables
      }
    }

    for (let i = 0; i < products.length; i++) {
      const p = products[i];
      if (p?.id) {
        void this.repo.insertImpression({
          userId: opts.userId ?? null,
          guestId: opts.guestId ?? null,
          block: resolvedStrategy,
          productId: p.id,
          position: i,
          surface: opts.surface ?? 'api',
        });
      }
    }

    const response = {
      block: resolvedStrategy,
      products,
      source: boost.preferAi ? 'ai_boosted' : abVariant ? 'ab_test' : 'event_driven',
      boost: boost.boost,
      abVariant,
      brandId: opts.brandId ?? null,
    };
    await this.redis.setJson(cacheKey, response, CACHE_TTL.MEDIUM);
    return response;
  }

  async trackClick(opts: {
    block: string;
    productId: string;
    userId?: string;
    guestId?: string;
    brandId?: string;
    position?: number;
    surface?: string;
  }) {
    await this.repo.insertClick({
      userId: opts.userId ?? null,
      guestId: opts.guestId ?? null,
      block: opts.block,
      productId: opts.productId,
      position: opts.position ?? null,
      surface: opts.surface ?? null,
    });

    if (opts.userId && this.abTests) {
      const assignment = await this.abTests.assignVariant(CX_AB_TEST_SLUG, opts.userId);
      if (assignment?.variantId) {
        await this.abTests.recordConversion(CX_AB_TEST_SLUG, assignment.variantId);
      }
    }

    return { ok: true };
  }
}
