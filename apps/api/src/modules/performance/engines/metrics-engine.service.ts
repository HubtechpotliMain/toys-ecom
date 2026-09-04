import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { createHash } from 'crypto';
import { hostname } from 'os';
import { RedisService } from '../../../redis/redis.module';
import { PerformanceRepository } from '../performance.repository';
import {
  percentile,
  PERF_METRIC_TYPES,
  PERF_REDIS_PREFIX,
  type PerfMetricType,
  SLOW_QUERY_THRESHOLD_MS,
} from '../performance.constants';
import { LatencyReservoir, mergeSnapshots, type ReservoirSnapshot } from './latency-reservoir';

/** How often accumulated metrics are published to Redis. */
const FLUSH_INTERVAL_MS = 30_000;
/** Series outlive several flush intervals, so a restarted instance ages out rather than vanishing. */
const SERIES_TTL_SECONDS = 300;
/** Cap on distinct route series held in memory, so a crawler cannot grow the map without bound. */
const MAX_ROUTE_SERIES = 500;

/**
 * Identifies this process's slice of the metrics.
 *
 * Each instance publishes its own keys rather than all instances contending on
 * one. That removes the lost-update race entirely — nothing is
 * read-modify-written any more — and readers merge across instances at query
 * time, which happens on an admin dashboard rather than on every customer
 * request.
 */
const INSTANCE_ID = `${hostname()}-${process.pid}`;

@Injectable()
export class MetricsEngineService implements OnModuleDestroy {
  private readonly logger = new Logger(MetricsEngineService.name);
  /** metricType -> accumulator */
  private readonly latencies = new Map<string, LatencyReservoir>();
  /** "METHOD /route" -> accumulator */
  private readonly routes = new Map<string, LatencyReservoir>();
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private droppedRouteSeries = 0;

  constructor(
    private readonly redis: RedisService,
    private readonly repo: PerformanceRepository,
  ) {
    this.flushTimer = setInterval(() => void this.flush(), FLUSH_INTERVAL_MS);
    // Never hold the process open just to publish metrics.
    this.flushTimer.unref?.();
  }

  async onModuleDestroy() {
    if (this.flushTimer) clearInterval(this.flushTimer);
    this.flushTimer = null;
    // Publish what accumulated since the last tick rather than losing the
    // final window on every deploy.
    await this.flush().catch(() => undefined);
  }

  /**
   * Records one observation.
   *
   * Synchronous and I/O-free, because this runs on every HTTP request via
   * PerformanceMetricsInterceptor. It previously did a getJson + setJson of an
   * array of up to 500 floats, then the same again for the per-route series,
   * plus a trace write — five Redis round-trips and four JSON
   * (de)serialisations of a multi-kilobyte payload, per request. Worse, a
   * read-modify-write is not atomic, so concurrent requests silently
   * overwrote each other and the reported p95 was wrong under precisely the
   * load it was supposed to measure.
   */
  recordLatency(
    metricType: PerfMetricType,
    durationMs: number,
    dimensions: Record<string, unknown> = {},
  ): void {
    this.bucket(this.latencies, metricType)?.record(durationMs);

    const route = dimensions.route;
    if (metricType === 'api_latency' && typeof route === 'string' && route) {
      this.bucket(this.routes, route)?.record(durationMs);
    }
  }

  private bucket(map: Map<string, LatencyReservoir>, key: string): LatencyReservoir | null {
    const existing = map.get(key);
    if (existing) return existing;
    if (map.size >= MAX_ROUTE_SERIES) {
      // A scanner hitting unmatched paths would otherwise create one series per
      // URL. Drop rather than grow; the count is surfaced on the next flush.
      this.droppedRouteSeries += 1;
      return null;
    }
    const created = new LatencyReservoir();
    map.set(key, created);
    return created;
  }

  /** Publishes this instance's accumulated series and clears them. */
  async flush(): Promise<void> {
    const writes: Array<Promise<unknown>> = [];

    for (const [type, reservoir] of this.latencies) {
      const snapshot = reservoir.drain();
      if (!snapshot) continue;
      writes.push(
        this.redis.setJson(
          `${PERF_REDIS_PREFIX}latency:${type}:${INSTANCE_ID}`,
          snapshot,
          SERIES_TTL_SECONDS,
        ),
      );
    }
    for (const [route, reservoir] of this.routes) {
      const snapshot = reservoir.drain();
      if (!snapshot) continue;
      writes.push(
        this.redis.setJson(
          `${PERF_REDIS_PREFIX}route:${route}:${INSTANCE_ID}`,
          snapshot,
          SERIES_TTL_SECONDS,
        ),
      );
    }
    if (!writes.length) return;

    const results = await Promise.allSettled(writes);
    const failed = results.filter((r) => r.status === 'rejected').length;
    if (failed) {
      this.logger.warn(`Metrics flush: ${failed}/${results.length} series failed to publish`);
    }
    if (this.droppedRouteSeries) {
      this.logger.warn(
        `Metrics: dropped ${this.droppedRouteSeries} route series over the cardinality cap (${MAX_ROUTE_SERIES})`,
      );
      this.droppedRouteSeries = 0;
    }
  }

  /** Merges one metric across every instance that has reported recently. */
  private async readMerged(pattern: string): Promise<ReservoirSnapshot> {
    const keys = await this.redis.scanKeys(pattern);
    if (!keys.length) return { count: 0, sum: 0, min: 0, max: 0, samples: [] };
    const snapshots = await Promise.all(keys.map((k) => this.redis.getJson<ReservoirSnapshot>(k)));
    return mergeSnapshots(snapshots.filter((s): s is ReservoirSnapshot => Boolean(s)));
  }

  async recordWebVital(name: string, value: number, path?: string) {
    try {
      const metricType = name.toLowerCase() as PerfMetricType;
      if (!PERF_METRIC_TYPES.includes(metricType)) return;
      this.recordLatency(metricType, value, { path, source: 'web_vitals' });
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
    const merged = await this.readMerged(`${PERF_REDIS_PREFIX}latency:${metricType}:*`);
    if (!merged.count) {
      return { metricType, count: 0, avg: 0, p50: 0, p95: 0, p99: 0 };
    }
    return {
      metricType,
      count: merged.count,
      // Exact: counts and sums are accumulated, not sampled. Only the
      // percentiles come from the bounded reservoir.
      avg: Math.round((merged.sum / merged.count) * 100) / 100,
      p50: percentile(merged.samples, 50),
      p95: percentile(merged.samples, 95),
      p99: percentile(merged.samples, 99),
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
    if (!keys.length) return [];
    const entries = await Promise.all(
      keys.map(async (key) => ({
        // Strip the trailing ":<instance>" so one route reported by several
        // instances merges into a single row.
        route: key.replace(`${PERF_REDIS_PREFIX}route:`, '').replace(/:[^:]+$/, ''),
        snapshot: await this.redis.getJson<ReservoirSnapshot>(key),
      })),
    );
    const byRoute = new Map<string, ReservoirSnapshot[]>();
    for (const { route, snapshot } of entries) {
      if (!snapshot?.count) continue;
      const list = byRoute.get(route) ?? [];
      list.push(snapshot);
      byRoute.set(route, list);
    }
    return [...byRoute.entries()]
      .map(([route, list]) => {
        const merged = mergeSnapshots(list);
        return {
          route,
          count: merged.count,
          avg: Math.round((merged.sum / merged.count) * 100) / 100,
          p95: percentile(merged.samples, 95),
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);
  }

  async persistSnapshots() {
    // Publish the current window first so the snapshot reflects it.
    await this.flush();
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
