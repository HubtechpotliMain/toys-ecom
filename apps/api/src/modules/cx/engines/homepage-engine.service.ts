import { Injectable } from '@nestjs/common';
import { RedisService } from '../../../redis/redis.module';
import { CACHE_TTL } from '../../../common/constants';
import { CxRepository } from '../cx.repository';
import { ProfileEngineService } from './profile-engine.service';
import { CxPersonalizationEngineService } from './personalization-engine.service';
import { RecommendationGatewayService } from './recommendation-gateway.service';
import { BrowsingHistoryEngineService } from './browsing-history-engine.service';

@Injectable()
export class HomepageEngineService {
  constructor(
    private readonly redis: RedisService,
    private readonly repo: CxRepository,
    private readonly profiles: ProfileEngineService,
    private readonly personalization: CxPersonalizationEngineService,
    private readonly recommendations: RecommendationGatewayService,
    private readonly browsing: BrowsingHistoryEngineService,
  ) {}

  async getPersonalizedHomepage(opts: { userId?: string; guestId?: string; brandId?: string }) {
    const segment = opts.brandId ?? 'all';
    const cacheKey = `cx:home:${segment}:${opts.userId ?? opts.guestId ?? 'anon'}`;
    const cached = await this.redis.getJson<unknown>(cacheKey);
    if (cached) return { ...(cached as object), cache: { hit: true, key: cacheKey, ttl: CACHE_TTL.SHORT } };

    const profile = await this.profiles.getOrCreateProfile(opts.userId, opts.guestId);
    const browse = await this.browsing.list({ ...opts, entityType: 'product', limit: 8 });
    let hasWishlist = false;
    if (opts.userId) {
      const ids = await this.repo.wishlistProductIds(opts.userId, 1);
      hasWishlist = ids.length > 0;
    }

    const sections = await this.personalization.resolveHomepageSections({
      userId: opts.userId,
      guestId: opts.guestId,
      engagementScore: profile?.engagementScore,
      hasWishlist,
      viewCount: browse.length,
      loyaltyTier: profile?.loyaltyTier,
      consentPersonalization: profile?.consentPersonalization,
    });

    const sectionData: Record<string, unknown> = {};
    const loaders: Array<Promise<void>> = [];

    for (const section of sections) {
      if (section === 'hero' || section === 'exclusive_offers') {
        sectionData[section] = { enabled: true };
        continue;
      }
      if (section === 'recommended_categories') {
        sectionData[section] = {
          categoryIds: profile?.preferredCategoryIds ?? [],
        };
        continue;
      }
      if (section === 'recommended_brands') {
        sectionData[section] = { brandIds: profile?.preferredBrandIds ?? [] };
        continue;
      }
      if (section === 'recommended_collections') {
        sectionData[section] = { themes: profile?.favoriteThemes ?? [] };
        continue;
      }

      const strategyMap: Record<string, string> = {
        continue_shopping: 'continue_shopping',
        trending: 'trending',
        recently_viewed: 'recently_viewed',
        new_arrivals: 'new_arrivals',
        based_on_wishlist: 'based_on_wishlist',
      };
      const strategy = strategyMap[section];
      if (strategy) {
        loaders.push(
          this.recommendations
            .getRecommendations(strategy, {
              userId: opts.userId,
              guestId: opts.guestId,
              brandId: opts.brandId,
              limit: 8,
              surface: 'homepage',
            })
            .then((res) => {
              sectionData[section] = res;
            })
            .catch(() => {
              // Individual section failure must not collapse the entire homepage response
            }),
        );
      }
    }

    await Promise.all(loaders);

    const response = {
      sections,
      sectionData,
      brandId: opts.brandId ?? null,
      cache: { hit: false, key: cacheKey, ttl: CACHE_TTL.SHORT, edgeHint: 'public, s-maxage=60, stale-while-revalidate=300' },
      profile: profile
        ? {
            engagementScore: profile.engagementScore,
            personalizationScore: profile.personalizationScore,
            loyaltyTier: profile.loyaltyTier,
            preferredCategoryIds: profile.preferredCategoryIds,
            preferredBrandIds: profile.preferredBrandIds,
          }
        : null,
    };

    await this.redis.setJson(cacheKey, response, CACHE_TTL.SHORT);
    return response;
  }
}
