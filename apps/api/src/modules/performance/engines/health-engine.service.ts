import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { createDatabase } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import { RedisService } from '../../../redis/redis.module';
import { QueueEngineService } from './queue-engine.service';
import { CacheEngineService } from './cache-engine.service';
import { MetricsEngineService } from './metrics-engine.service';

@Injectable()
export class HealthEngineService {
  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly redis: RedisService,
    private readonly queues: QueueEngineService,
    private readonly cache: CacheEngineService,
    private readonly metrics: MetricsEngineService,
  ) {}

  async checkDatabase() {
    const start = Date.now();
    try {
      await this.drizzle.db.execute(sql`SELECT 1`);
      const latencyMs = Date.now() - start;
      await this.metrics.recordLatency('db_latency', latencyMs);
      return { status: 'ok' as const, latencyMs };
    } catch (err) {
      return { status: 'error' as const, error: String(err) };
    }
  }

  async checkRedis() {
    const start = Date.now();
    try {
      await this.redis.client.ping();
      const latencyMs = Date.now() - start;
      return { status: 'ok' as const, latencyMs, usingMemoryFallback: this.redis.usingMemoryFallback };
    } catch (err) {
      return { status: 'error' as const, error: String(err) };
    }
  }

  async extendedHealth() {
    const [database, redisCache, queueOverview, apiMetrics, cacheStats] = await Promise.all([
      this.checkDatabase(),
      this.checkRedis(),
      this.queues.getOverview(),
      this.metrics.getMetricSummary('api_latency'),
      this.cache.getAllStats(),
    ]);

    const services = {
      database: database.status,
      redis: redisCache.status,
      queues: queueOverview.enabled ? 'ok' : 'degraded',
    };

    const allOk = Object.values(services).every((s) => s === 'ok');
    const status = allOk ? 'healthy' : services.database === 'error' || redisCache.status === 'error' ? 'unhealthy' : 'degraded';

    const totalCacheKeys = cacheStats.reduce((n, c) => n + (c?.keyCount ?? 0), 0);
    const avgHitRate =
      cacheStats.filter((c) => c?.hitRate != null).length > 0
        ? Math.round(
            (cacheStats.reduce((n, c) => n + (c?.hitRate ?? 0), 0) /
              cacheStats.filter((c) => c?.hitRate != null).length) *
              100,
          ) / 100
        : null;

    return {
      status,
      timestamp: new Date().toISOString(),
      services,
      database,
      redis: redisCache,
      queues: {
        enabled: queueOverview.enabled,
        waiting: queueOverview.totals.waiting,
        active: queueOverview.totals.active,
        failed: queueOverview.totals.failed,
      },
      api: apiMetrics,
      cache: {
        totalKeys: totalCacheKeys,
        avgHitRate,
        namespaces: cacheStats.length,
      },
    };
  }
}
