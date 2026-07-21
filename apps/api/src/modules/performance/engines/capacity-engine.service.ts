import { Injectable } from '@nestjs/common';
import { MetricsEngineService } from './metrics-engine.service';
import { QueueEngineService } from './queue-engine.service';
import { HealthEngineService } from './health-engine.service';
import { CacheEngineService } from './cache-engine.service';
import { DEFAULT_PERFORMANCE_BUDGETS } from '../performance.constants';

/** Phase 17.6 — capacity planning from live metrics */
@Injectable()
export class CapacityEngineService {
  constructor(
    private readonly metrics: MetricsEngineService,
    private readonly queues: QueueEngineService,
    private readonly health: HealthEngineService,
    private readonly cache: CacheEngineService,
  ) {}

  async plan() {
    const [api, search, queueOverview, health, cacheStats] = await Promise.all([
      this.metrics.getMetricSummary('api_latency'),
      this.metrics.getMetricSummary('search_latency'),
      this.queues.getOverview(),
      this.health.extendedHealth(),
      this.cache.getAllStats(),
    ]);

    const targetConcurrent = 10_000;
    const apiBudget = DEFAULT_PERFORMANCE_BUDGETS.api_latency_ms;
    const searchBudget = DEFAULT_PERFORMANCE_BUDGETS.search_latency_ms;

    const apiHeadroom =
      api.p95 > 0 ? Math.max(0, Math.round(((apiBudget - api.p95) / apiBudget) * 100)) : 100;
    const searchHeadroom =
      search.p95 > 0
        ? Math.max(0, Math.round(((searchBudget - search.p95) / searchBudget) * 100))
        : 100;

    const queuePressure = queueOverview.totals.waiting + queueOverview.totals.failed;
    const cacheHit =
      cacheStats.filter((c) => c?.hitRate != null).length > 0
        ? Math.round(
            cacheStats.reduce((n, c) => n + (c?.hitRate ?? 0), 0) /
              cacheStats.filter((c) => c?.hitRate != null).length,
          )
        : null;

    const estimatedCapacity =
      api.p95 <= 0
        ? targetConcurrent
        : Math.min(
            targetConcurrent,
            Math.max(500, Math.round(targetConcurrent * (apiBudget / Math.max(api.p95, 1)))),
          );

    const recommendations: string[] = [];
    if (api.p95 > apiBudget) {
      recommendations.push('API p95 exceeds budget — scale API replicas and warm Redis caches');
    }
    if (search.p95 > searchBudget) {
      recommendations.push('Search p95 exceeds 100ms — increase Meilisearch replicas / cache TTL');
    }
    if (queuePressure > 100) {
      recommendations.push('Queue backlog high — increase worker concurrency for AI/SEARCH/ANALYTICS');
    }
    if (cacheHit != null && cacheHit < 60) {
      recommendations.push('Cache hit rate < 60% — review TTLs and invalidation churn');
    }
    if (!queueOverview.enabled) {
      recommendations.push('Redis/queues disabled — production must use Redis for horizontal scale');
    }
    if (!recommendations.length) {
      recommendations.push('System within budgets — validate with load-test suite before peak events');
    }

    return {
      targetConcurrentUsers: targetConcurrent,
      estimatedSustainableConcurrent: estimatedCapacity,
      headroom: { apiPercent: apiHeadroom, searchPercent: searchHeadroom },
      live: {
        apiP95: api.p95,
        searchP95: search.p95,
        queueWaiting: queueOverview.totals.waiting,
        queueFailed: queueOverview.totals.failed,
        cacheHitRate: cacheHit,
        healthStatus: health.status,
      },
      budgets: DEFAULT_PERFORMANCE_BUDGETS,
      horizontalScaling: {
        statelessApi: true,
        redisRequired: true,
        queueWorkersIndependent: true,
        recommendedApiReplicas: estimatedCapacity >= 8000 ? 4 : estimatedCapacity >= 3000 ? 2 : 1,
        recommendedSearchReplicas: search.p95 > searchBudget ? 2 : 1,
      },
      recommendations,
    };
  }
}
