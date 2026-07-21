import { createHash } from 'crypto';
import { Injectable } from '@nestjs/common';
import { CACHE_TTL } from '../../common/constants';
import { RedisService } from '../../redis/redis.module';
import { CacheEngineService } from '../performance/engines/cache-engine.service';

/** Phase 17.2 — catalog read-through cache + unified invalidation */
@Injectable()
export class CatalogCacheService {
  private readonly prefix = 'catalog:';

  constructor(
    private readonly redis: RedisService,
    private readonly cacheEngine: CacheEngineService,
  ) {}

  async getOrSet<T>(key: string, ttlSeconds: number, fetcher: () => Promise<T>): Promise<T> {
    const fullKey = `${this.prefix}${key}`;
    const cached = await this.redis.getJson<T>(fullKey);
    if (cached != null) {
      this.cacheEngine.recordCacheAccess('product', true);
      return cached;
    }
    this.cacheEngine.recordCacheAccess('product', false);
    const value = await fetcher();
    await this.redis.setJson(fullKey, value, ttlSeconds);
    return value;
  }

  hashQuery(input: Record<string, unknown>): string {
    return createHash('sha256').update(JSON.stringify(input)).digest('hex').slice(0, 24);
  }

  async onTaxonomyWrite(triggeredBy = 'catalog_taxonomy') {
    return this.cacheEngine.invalidateCatalogTaxonomy(triggeredBy);
  }

  async onProductWrite(triggeredBy = 'catalog_product') {
    return this.cacheEngine.invalidateCatalogProducts(triggeredBy);
  }

  async onBrandOrCollectionWrite(triggeredBy = 'catalog_brand_collection') {
    await this.onTaxonomyWrite(triggeredBy);
    await this.cacheEngine.invalidateSearchCache(triggeredBy);
  }
}

export { CACHE_TTL };
