import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../../../redis/redis.module';
import { PerformanceRepository } from '../performance.repository';
import {
  CACHE_NAMESPACES,
  type CacheNamespace,
  PERF_REDIS_PREFIX,
} from '../performance.constants';

@Injectable()
export class CacheEngineService {
  private readonly logger = new Logger(CacheEngineService.name);

  constructor(
    private readonly redis: RedisService,
    private readonly repo: PerformanceRepository,
  ) {}

  listNamespaces() {
    return Object.entries(CACHE_NAMESPACES).map(([key, cfg]) => ({
      namespace: key,
      ...cfg,
    }));
  }

  async countKeys(namespace: CacheNamespace): Promise<number> {
    const cfg = CACHE_NAMESPACES[namespace];
    if (!cfg) return 0;
    const keys = await this.redis.scanKeys(`${cfg.prefix}*`);
    return keys.length;
  }

  async getNamespaceStats(namespace: CacheNamespace) {
    const cfg = CACHE_NAMESPACES[namespace];
    if (!cfg) return null;
    const keys = await this.redis.scanKeys(`${cfg.prefix}*`);
    const hitsRaw = await this.redis.get(`${PERF_REDIS_PREFIX}cache:hits:${namespace}`);
    const missesRaw = await this.redis.get(`${PERF_REDIS_PREFIX}cache:misses:${namespace}`);
    const hits = Number(hitsRaw ?? 0);
    const misses = Number(missesRaw ?? 0);
    const total = hits + misses;
    return {
      namespace,
      label: cfg.label,
      prefix: cfg.prefix,
      keyCount: keys.length,
      ttlSeconds: cfg.ttl,
      hits,
      misses,
      hitRate: total > 0 ? Math.round((hits / total) * 10000) / 100 : null,
    };
  }

  async getAllStats() {
    const namespaces = Object.keys(CACHE_NAMESPACES) as CacheNamespace[];
    const stats = await Promise.all(namespaces.map((ns) => this.getNamespaceStats(ns)));
    return stats.filter(Boolean);
  }

  recordCacheAccess(namespace: CacheNamespace, hit: boolean) {
    const field = hit ? 'hits' : 'misses';
    void this.incrementCounter(`${PERF_REDIS_PREFIX}cache:${field}:${namespace}`);
  }

  async invalidateNamespace(
    namespace: CacheNamespace,
    triggeredBy = 'manual',
    actorId?: string,
  ) {
    const cfg = CACHE_NAMESPACES[namespace];
    if (!cfg) throw new Error(`Unknown cache namespace: ${namespace}`);
    const pattern = `${cfg.prefix}*`;
    // Avoid SCAN storms when Redis circuit is OPEN / quota exceeded
    if (this.redis.isDegraded) {
      this.logger.warn(`Skipping cache SCAN for ${namespace} — Redis degraded`);
      return { namespace, keysDeleted: 0, pattern };
    }
    const keys = await this.redis.scanKeys(pattern);
    let deleted = 0;
    for (const key of keys) {
      await this.redis.del(key);
      deleted++;
    }
    try {
      await this.repo.logCacheInvalidation({
        namespace,
        pattern,
        keysDeleted: deleted,
        triggeredBy,
        actorId,
      });
    } catch (err) {
      // Table may not exist until migrations catch up — never block product writes.
      this.logger.warn(
        `Cache invalidation audit skipped: ${err instanceof Error ? err.message : 'unknown error'}`,
      );
    }
    this.logger.log(`Invalidated ${deleted} keys in ${namespace}`);
    return { namespace, keysDeleted: deleted, pattern };
  }

  async invalidatePattern(pattern: string, triggeredBy = 'pattern', actorId?: string) {
    if (this.redis.isDegraded) {
      this.logger.warn(`Skipping cache SCAN for ${pattern} — Redis degraded`);
      return { pattern, keysDeleted: 0 };
    }
    const keys = await this.redis.scanKeys(pattern);
    for (const key of keys) {
      await this.redis.del(key);
    }
    try {
      await this.repo.logCacheInvalidation({
        namespace: 'custom',
        pattern,
        keysDeleted: keys.length,
        triggeredBy,
        actorId,
      });
    } catch (err) {
      this.logger.warn(
        `Cache invalidation audit skipped: ${err instanceof Error ? err.message : 'unknown error'}`,
      );
    }
    return { pattern, keysDeleted: keys.length };
  }

  async invalidateAll(actorId?: string) {
    const results = [];
    for (const ns of Object.keys(CACHE_NAMESPACES) as CacheNamespace[]) {
      results.push(await this.invalidateNamespace(ns, 'invalidate_all', actorId));
    }
    return results;
  }

  /** Phase 17.2 — catalog category/brand taxonomy writes */
  async invalidateCatalogTaxonomy(triggeredBy = 'catalog_taxonomy', actorId?: string) {
    const results = await Promise.all([
      this.invalidatePattern('catalog:categories*', triggeredBy, actorId),
      this.invalidatePattern('catalog:category:*', triggeredBy, actorId),
      this.invalidatePattern('catalog:brands*', triggeredBy, actorId),
      this.invalidatePattern('catalog:brand:*', triggeredBy, actorId),
      this.invalidatePattern('catalog:collections*', triggeredBy, actorId),
      this.invalidatePattern('catalog:collection:*', triggeredBy, actorId),
    ]);
    return {
      keysDeleted: results.reduce((n, r) => n + r.keysDeleted, 0),
      patterns: results.length,
    };
  }

  /** Phase 17.2 — product/catalog mutations + downstream search & rec caches */
  async invalidateCatalogProducts(triggeredBy = 'catalog_product', actorId?: string) {
    const [product, search, recommendation] = await Promise.all([
      this.invalidateNamespace('product', triggeredBy, actorId),
      this.invalidateNamespace('search', triggeredBy, actorId),
      this.invalidateNamespace('recommendation', triggeredBy, actorId),
    ]);
    return { product, search, recommendation };
  }

  /** Phase 17.2 — CMS content writes */
  async invalidateCmsContent(triggeredBy = 'cms_write', actorId?: string) {
    return this.invalidateNamespace('cms', triggeredBy, actorId);
  }

  /** Phase 17.2 — search index / synonym / rule writes */
  async invalidateSearchCache(triggeredBy = 'search_write', actorId?: string) {
    return this.invalidateNamespace('search', triggeredBy, actorId);
  }

  /**
   * One atomic INCR instead of a GET followed by a SET.
   *
   * The read-modify-write version cost two round-trips per cache access — and
   * this is called on every catalog and search cache read — while also losing
   * increments whenever two requests interleaved, so the hit rate it reported
   * was understated by exactly the concurrency it was measuring.
   */
  private async incrementCounter(key: string) {
    await this.redis.incr(key, 86400);
  }
}
