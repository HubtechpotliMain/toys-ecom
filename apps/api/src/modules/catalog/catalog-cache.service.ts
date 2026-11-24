import { createHash } from 'crypto';
import { Inject, Injectable, Logger, Optional, type OnApplicationBootstrap } from '@nestjs/common';
import { inArray } from 'drizzle-orm';
import { products, type createDatabase } from '@repo/database';
import { CACHE_TTL, DRIZZLE } from '../../common/constants';
import { StorefrontProductRevalidator } from '../../common/storefront-product-revalidator';
import { revalidateStorefrontTags, STOREFRONT_TAXONOMY_TAGS } from '../../common/storefront-revalidate';
import { RedisService } from '../../redis/redis.module';
import { QueueService } from '../../queue/queue.module';
import { scheduleClaudeAutoDraft } from '../../common/claude-auto-draft';
import { CacheEngineService } from '../performance/engines/cache-engine.service';

/** Phase 17.2 — catalog read-through cache + unified invalidation */
@Injectable()
export class CatalogCacheService implements OnApplicationBootstrap {
  private readonly logger = new Logger(CatalogCacheService.name);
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

  /**
   * In-process tier in front of Redis.
   *
   * Everything stored here is public catalogue data that the HTTP layer
   * already lets shared caches hold for 120–300s (see the Cache-Control
   * headers in catalog.controller.ts), so a short local copy adds no new
   * staleness class. What it removes is a Redis round-trip on every read:
   * measured live, one Redis command costs ~240ms from the API's region,
   * which made a "cached" listing slower than the database query it cached.
   * Bounded in size and TTL; namespace invalidations clear it on this
   * instance, and the TTL bounds the window on any other instance.
   */
  private readonly local = new Map<string, { value: unknown; expiresAt: number }>();
  private static readonly LOCAL_MAX_ENTRIES = 500;
  private static readonly LOCAL_MAX_TTL_SECONDS = 30;

  /**
   * Batches "this product changed" signals and tells the storefront to refetch
   * those products. Disabled under test and when no database handle is wired.
   */
  private readonly storefrontProducts: StorefrontProductRevalidator | null;

  constructor(
    private readonly redis: RedisService,
    private readonly cacheEngine: CacheEngineService,
    @Optional() @Inject(DRIZZLE) drizzle?: ReturnType<typeof createDatabase>,
    @Optional() private readonly queue?: QueueService,
  ) {
    this.storefrontProducts =
      drizzle && process.env.NODE_ENV !== 'test' && !process.env.VITEST
        ? new StorefrontProductRevalidator({
            warn: (m) => this.logger.warn(m),
            resolveSlugs: async (ids) => {
              const rows = await drizzle.db
                .select({ slug: products.slug })
                .from(products)
                .where(inArray(products.id, ids));
              return rows.map((r) => r.slug);
            },
          })
        : null;
  }

  /**
   * Migrations run on boot (run-migrate.cjs) and can rename or delete
   * categories and brands without going through this service, so nothing told
   * the storefront: migration 0095 renamed barbie-dolls and its old page kept
   * rendering on dynamic routes. One taxonomy revalidation per boot closes
   * that gap. Fire-and-forget; skipped under test.
   */
  onApplicationBootstrap() {
    // Logged once per boot so the deploy log shows whether the storefront
    // accepted it (a wrong URL or secret otherwise fails silently).
    void this.revalidateStorefrontTaxonomy()?.then((r) =>
      this.logger.log(
        'skipped' in r
          ? 'Storefront revalidation skipped: no REVALIDATE_SECRET'
          : `Storefront revalidation on boot: ${r.results.filter((x) => x.ok).length}/${r.results.length} tags accepted`,
      ),
    );
  }

  private revalidateStorefrontTaxonomy() {
    if (process.env.NODE_ENV === 'test' || process.env.VITEST) return undefined;
    return revalidateStorefrontTags(STOREFRONT_TAXONOMY_TAGS);
  }

  async getOrSet<T>(key: string, ttlSeconds: number, fetcher: () => Promise<T>): Promise<T> {
    const fullKey = `${this.prefix}${key}`;
    const local = this.readLocal<T>(fullKey);
    if (local !== undefined) return local;
    try {
      const cached = await this.redis.getJson<T>(fullKey);
      if (cached != null) {
        this.cacheEngine.recordCacheAccess('product', true);
        this.writeLocal(fullKey, cached, ttlSeconds);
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
      this.writeLocal(fullKey, value, ttlSeconds);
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
  private readLocal<T>(fullKey: string): T | undefined {
    const hit = this.local.get(fullKey);
    if (!hit) return undefined;
    if (hit.expiresAt <= Date.now()) {
      this.local.delete(fullKey);
      return undefined;
    }
    return hit.value as T;
  }

  private writeLocal(fullKey: string, value: unknown, ttlSeconds: number) {
    if (value == null) return;
    const ttl = Math.min(ttlSeconds, CatalogCacheService.LOCAL_MAX_TTL_SECONDS);
    if (ttl <= 0) return;
    if (this.local.size >= CatalogCacheService.LOCAL_MAX_ENTRIES) {
      // Map iterates in insertion order, so this drops the oldest entry.
      const oldest = this.local.keys().next().value;
      if (oldest !== undefined) this.local.delete(oldest);
    }
    this.local.delete(fullKey);
    this.local.set(fullKey, { value, expiresAt: Date.now() + ttl * 1000 });
  }

  /** Drops every locally held entry on this instance. */
  clearLocal() {
    this.local.clear();
  }

  async invalidateKey(key: string) {
    const fullKey = `${this.prefix}${key}`;
    this.inFlight.delete(fullKey);
    this.local.delete(fullKey);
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

  /**
   * @param productId when the caller knows which product changed, the
   *   storefront is told to refetch that product (debounced, fire-and-forget).
   */
  async onProductWrite(triggeredBy = 'catalog_product', productId?: string) {
    this.clearLocal();
    if (productId) this.storefrontProducts?.schedule(productId);
    // A new or edited product may qualify for an automatic content draft.
    // Enqueue-only, off unless AI_CLAUDE_AUTO_DRAFT=true; the worker decides.
    scheduleClaudeAutoDraft(this.queue, productId);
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
    this.clearLocal();
    // The storefront's own fetch cache, too: without this a renamed or deleted
    // category or brand kept rendering its old page (see storefront-revalidate.ts).
    void this.revalidateStorefrontTaxonomy();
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
