import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import { RedisService } from '../../../redis/redis.module';
import { PerformanceRepository } from '../performance.repository';
import {
  avg,
  percentile,
  PERF_METRIC_TYPES,
  PERF_REDIS_PREFIX,
  type PerfMetricType,
  SLOW_QUERY_THRESHOLD_MS,
} from '../performance.constants';

interface LatencyBucket {
  count: number;
  sum: number;
  values: number[];
}

@Injectable()
export class MetricsEngineService {
  private readonly logger = new Logger(MetricsEngineService.name);

  constructor(
    private readonly redis: RedisService,
    private readonly repo: PerformanceRepository,
  ) {}

  async recordLatency(
    metricType: PerfMetricType,
    durationMs: number,
    dimensions: Record<string, unknown> = {},
  ) {
    const key = `${PERF_REDIS_PREFIX}latency:${metricType}`;
    const bucket = (await this.redis.getJson<LatencyBucket>(key)) ?? {
      count: 0,
      sum: 0,
      values: [],
    };
    bucket.count += 1;
    bucket.sum += durationMs;
    bucket.values.push(durationMs);
    if (bucket.values.length > 500) bucket.values = bucket.values.slice(-500);
    await this.redis.setJson(key, bucket, 3600);

    if (metricType === 'api_latency' && dimensions.route) {
      const routeKey = `${PERF_REDIS_PREFIX}route:${String(dimensions.route)}`;
      const routeBucket = (await this.redis.getJson<LatencyBucket>(routeKey)) ?? {
        count: 0,
        sum: 0,
        values: [],
      };
      routeBucket.count += 1;
      routeBucket.sum += durationMs;
      routeBucket.values.push(durationMs);
      if (routeBucket.values.length > 200) routeBucket.values = routeBucket.values.slice(-200);
      await this.redis.setJson(routeKey, routeBucket, 3600);
    }
  }

  async recordWebVital(name: string, value: number, path?: string) {
    try {
      const metricType = name.toLowerCase() as PerfMetricType;
      if (!PERF_METRIC_TYPES.includes(metricType)) return;
      await this.recordLatency(metricType, value, { path, source: 'web_vitals' });
      await this.repo.insertMetricSnapshot({
        metricType,
        value: String(value),
        unit: metricType === 'cls' ? 'score' : 'ms',
        dimensions: path ? { path } : {},
      });
    } catch (err) {
      this.logger.warn(`recordWebVital failed for "${name}": ${String(err)}`);
    }
  }

  async recordSlowQuery(data: {
    query: string;
    durationMs: number;
    sourceModule?: string;
    route?: string;
  }) {
    if (data.durationMs < SLOW_QUERY_THRESHOLD_MS) return;
    const hash = createHash('sha256').update(data.query).digest('hex').slice(0, 64);
    await this.repo.insertSlowQuery({
      queryHash: hash,
      queryPreview: data.query.slice(0, 500),
      durationMs: data.durationMs,
      sourceModule: data.sourceModule,
      route: data.route,
    });
  }

  async getMetricSummary(metricType: PerfMetricType) {
    const key = `${PERF_REDIS_PREFIX}latency:${metricType}`;
    const bucket = await this.redis.getJson<LatencyBucket>(key);
    if (!bucket || !bucket.count) {
      return { metricType, count: 0, avg: 0, p50: 0, p95: 0, p99: 0 };
    }
    return {
      metricType,
      count: bucket.count,
      avg: Math.round(avg(bucket.values) * 100) / 100,
      p50: percentile(bucket.values, 50),
      p95: percentile(bucket.values, 95),
      p99: percentile(bucket.values, 99),
    };
  }

  async getAllMetricsSummary() {
    const types: PerfMetricType[] = [
      'api_latency',
      'db_latency',
      'search_latency',
      'ai_latency',
      'checkout_latency',
      'lcp',
      'fcp',
      'cls',
      'inp',
      'ttfb',
    ];
    return Promise.all(types.map((t) => this.getMetricSummary(t)));
  }

  async getTopRoutes(limit = 15) {
    const keys = await this.redis.scanKeys(`${PERF_REDIS_PREFIX}route:*`);
    const routes: Array<{ route: string; count: number; avg: number; p95: number }> = [];
    for (const key of keys.slice(0, 50)) {
      const bucket = await this.redis.getJson<LatencyBucket>(key);
      if (!bucket?.count) continue;
      routes.push({
        route: key.replace(`${PERF_REDIS_PREFIX}route:`, ''),
        count: bucket.count,
        avg: Math.round(avg(bucket.values) * 100) / 100,
        p95: percentile(bucket.values, 95),
      });
    }
    return routes.sort((a, b) => b.count - a.count).slice(0, limit);
  }

  async persistSnapshots() {
    const summaries = await this.getAllMetricsSummary();
    for (const s of summaries) {
      if (!s.count) continue;
      await this.repo.insertMetricSnapshot({
        metricType: s.metricType,
        value: String(s.p95),
        unit: 'ms',
        dimensions: { avg: s.avg, p50: s.p50, p99: s.p99, count: s.count },
      });
    }
    this.logger.debug(`Persisted ${summaries.filter((s) => s.count).length} metric snapshots`);
    return summaries.filter((s) => s.count);
  }

  async getAnalytics(days = 7) {
    const since = new Date(Date.now() - days * 86400000);
    const [snapshots, budgets, slowQueries] = await Promise.all([
      this.repo.listRecentMetrics(since),
      this.repo.listBudgets(),
      this.repo.listSlowQueries(20),
    ]);
    const live = await this.getAllMetricsSummary();
    return { snapshots, budgets, slowQueries, live };
  }
}
