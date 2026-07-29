import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type { RecommendationBlock } from '@repo/types';
import { softModuleInit } from '../../common/utils/soft-module-init';
import { CatalogRepository } from '../catalog/catalog.repository';
import { RedisService } from '../../redis/redis.module';
import { CACHE_TTL } from '../../common/constants';
import { RecommendationsRepository } from './recommendations.repository';

@Injectable()
export class RecommendationsService implements OnModuleInit {
  private readonly logger = new Logger(RecommendationsService.name);

  constructor(
    private readonly repo: RecommendationsRepository,
    private readonly catalog: CatalogRepository,
    private readonly redis: RedisService,
  ) {}

  onModuleInit() {
    void softModuleInit(this.logger, 'RecommendationsService', () => {
      void this.refreshRollups();
      setInterval(() => void this.refreshRollups(), 24 * 3600 * 1000);
    });
  }

  async refreshRollups() {
    try {
      await this.repo.refreshCoPurchases();
      await this.repo.refreshSalesDaily();
      this.logger.log('Recommendation rollups refreshed');
    } catch (err) {
      this.logger.warn(`Rollup refresh failed: ${String(err)}`);
    }
  }

  recordView(productId: string) {
    return this.repo.bumpDailyView(productId);
  }

  private async mapIds(ids: string[]) {
    if (!ids.length) return [];
    const rows = await this.catalog.listProducts({ productIds: ids, limit: ids.length, offset: 0 });
    const order = new Map(ids.map((id, i) => [id, i]));
    return (await this.catalog.mapToProductListItems(rows)).sort(
      (a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0),
    );
  }

  async getBlock(
    block: RecommendationBlock,
    opts: { productId?: string; userId?: string; guestId?: string; limit?: number },
  ) {
    const limit = opts.limit ?? 8;
    const cacheKey = `rec:${block}:${opts.productId ?? 'none'}:${opts.userId ?? opts.guestId ?? 'anon'}:${limit}`;
    const cached = await this.redis.getJson<unknown[]>(cacheKey);
    if (cached) return { block, products: cached };

    let ids: string[] = [];
    const [product] = opts.productId ? await this.repo.findProduct(opts.productId) : [];

    switch (block) {
      case 'frequently_bought_together':
      case 'also_bought': {
        const cachedPairs = await this.repo.coPurchases(opts.productId!, limit);
        ids = cachedPairs.length
          ? cachedPairs.map((p) => p.productId)
          : (await this.repo.liveCoPurchase(opts.productId!, limit)).map((p) => p.productId);
        if (!ids.length && opts.productId) {
          const manual = await this.repo.manualRelations(opts.productId, 'also_bought', limit);
          ids = manual.map((m) => m.relatedId);
        }
        break;
      }
      case 'related':
      case 'similar_category': {
        if (product) {
          const manual = await this.repo.manualRelations(opts.productId!, 'related', limit);
          if (manual.length) {
            ids = manual.map((m) => m.relatedId);
            break;
          }
          const similar = await this.repo.similarCategory(product.id, product.categoryId, limit);
          ids = similar.map((s) => s.id);
        }
        break;
      }
      case 'same_brand':
        if (product) ids = (await this.repo.sameBrand(product.brandId, product.id, limit)).map((p) => p.id);
        break;
      case 'same_age':
        if (product) ids = (await this.repo.sameAge(product.ageMin, product.ageMax, product.id, limit)).map((p) => p.id);
        break;
      case 'same_collection':
        if (opts.productId) ids = (await this.repo.sameCollection(opts.productId, limit)).map((p) => p.id);
        break;
      case 'price_range':
        if (product) ids = (await this.repo.priceRange(product.basePrice, product.id, limit)).map((p) => p.id);
        break;
      case 'trending': {
        const rows = await this.repo.trending(limit);
        ids = rows.map((r) => r.productId);
        if (!ids.length) {
          const fallback = await this.catalog.listProducts({ sort: 'popular', limit, offset: 0 });
          ids = fallback.map((p) => p.id);
        }
        break;
      }
      case 'best_sellers': {
        const rows = await this.repo.bestSellers(limit);
        ids = rows.map((r) => r.productId);
        if (!ids.length) {
          const fallback = await this.catalog.listProducts({ sort: 'popular', limit, offset: 0 });
          ids = fallback.map((p) => p.id);
        }
        break;
      }
      case 'recently_viewed':
      case 'continue_shopping':
        ids = (await this.repo.recentlyViewed(opts.userId, opts.guestId, opts.productId, limit)).map((r) => r.productId);
        break;
      case 'new_arrivals':
        ids = (await this.repo.newArrivals(limit)).map((p) => p.id);
        break;
      case 'featured':
        ids = (await this.repo.featured(limit)).map((p) => p.id);
        break;
      case 'discounted':
        ids = (await this.repo.discounted(limit)).map((p) => p.id);
        break;
      case 'festival_picks':
        ids = (await this.repo.featured(limit)).map((p) => p.id);
        break;
      case 'you_may_also_like':
      case 'based_on_wishlist':
      case 'based_on_cart':
      case 'ai_recommendations':
      case 'learning_toys':
      case 'stem':
      case 'seasonal':
      case 'premium_picks': {
        if (product) {
          const similar = await this.repo.similarCategory(product.id, product.categoryId, limit);
          ids = similar.map((s) => s.id);
        } else {
          ids = (await this.repo.featured(limit)).map((p) => p.id);
        }
        break;
      }
      case 'based_on_search':
      case 'budget_picks':
        ids = (await this.repo.discounted(limit)).map((p) => p.id);
        break;
      case 'age_based':
        if (product) ids = (await this.repo.sameAge(product.ageMin, product.ageMax, product.id, limit)).map((p) => p.id);
        else ids = (await this.repo.featured(limit)).map((p) => p.id);
        break;
      default:
        ids = [];
    }

    const products = await this.mapIds(ids);
    await this.redis.setJson(cacheKey, products, CACHE_TTL.MEDIUM);
    return { block, products };
  }
}
