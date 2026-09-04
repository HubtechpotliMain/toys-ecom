import { createHash } from 'crypto';
import { Injectable } from '@nestjs/common';
import { CACHE_TTL } from '../../common/constants';
import { RedisService } from '../../redis/redis.module';
import { CacheEngineService } from '../performance/engines/cache-engine.service';

/** Phase 17.2 — catalog read-through cache + unified invalidation */
@Injectable()
export class CatalogCacheService {
  private readonly prefix = 'catalog:';

  /**
   * In-flight regenerations, keyed by cache key.
   *
   * Without this, every TTL boundary is a thundering herd: the listing and
   * category caches have a 60s TTL, so once a minute every concurrent request
   * for the busiest category misses together and each one runs the full
   * multi-query build. This collapses them to one build per key per instance —
   * the rest await the same promise.
   */
  private readonly inFlight = new Map<string, Promise<unknown>>();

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

    const pending = this.inFlight.get(fullKey);
    if (pending) return pending as Promise<T>;

    const build = (async () => {
      const value = await fetcher();
      try {
        await this.redis.setJson(fullKey, value, ttlSeconds);
      } catch {
        // Never fail the request because a cache write failed
      }
      return value;
    })().finally(() => {
      // Cleared in `finally` so a failed build does not poison the key —
      // the next caller retries rather than awaiting a rejected promise.
      this.inFlight.delete(fullKey);
    });

    this.inFlight.set(fullKey, build);
    return build;
  }

  /**
   * Drops one cached entry.
   *
   * Namespace invalidation is a SCAN plus a delete loop, which is far too blunt
   * for "a CMS editor changed the homepage" — that would evict every cached
   * product listing too. This targets the single key that actually changed.
   */
  async invalidateKey(key: string) {
    const fullKey = `${this.prefix}${key}`;
    this.inFlight.delete(fullKey);
    try {
      await this.redis.del(fullKey);
    } catch {
      // A failed invalidation is a stale entry for at most one TTL, never an
      // error the caller should have to handle.
    }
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
