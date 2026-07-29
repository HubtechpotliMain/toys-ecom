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
    try {
      const cached = await this.redis.getJson<T>(fullKey);
      if (cached != null) {
        this.cacheEngine.recordCacheAccess('product', true);
        return cached;
      }
    } catch {
      // Redis degraded / circuit OPEN — fall through to DB
    }
    this.cacheEngine.recordCacheAccess('product', false);
    const value = await fetcher();
    try {
      await this.redis.setJson(fullKey, value, ttlSeconds);
    } catch {
      // Never fail the request because cache write failed
    }
    return value;
  }

  hashQuery(input: Record<string, unknown>): string {
    return createHash('sha256').update(JSON.stringify(input)).digest('hex').slice(0, 24);
  }

  async onProductWrite(triggeredBy = 'catalog_product') {
    try {
      return await this.cacheEngine.invalidateCatalogProducts(triggeredBy);
    } catch (err) {
      // Never block catalog mutations on cache/audit side-effects.
      console.warn(
        `[CatalogCache] invalidate skipped: ${err instanceof Error ? err.message : 'unknown'}`,
      );
      return null;
    }
  }

  async onTaxonomyWrite(triggeredBy = 'catalog_taxonomy') {
    try {
      return await this.cacheEngine.invalidateCatalogTaxonomy(triggeredBy);
    } catch (err) {
      console.warn(
        `[CatalogCache] taxonomy invalidate skipped: ${err instanceof Error ? err.message : 'unknown'}`,
      );
      return null;
    }
  }

  async onBrandOrCollectionWrite(triggeredBy = 'catalog_brand_collection') {
    try {
      await this.onTaxonomyWrite(triggeredBy);
      await this.cacheEngine.invalidateSearchCache(triggeredBy);
    } catch (err) {
      console.warn(
        `[CatalogCache] brand/collection invalidate skipped: ${err instanceof Error ? err.message : 'unknown'}`,
      );
      return null;
    }
  }
}

export { CACHE_TTL };
