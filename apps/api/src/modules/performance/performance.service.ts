import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { captureException } from '../../common/observability/sentry';
import { CacheEngineService } from './engines/cache-engine.service';
import { QueueEngineService } from './engines/queue-engine.service';
import { MetricsEngineService } from './engines/metrics-engine.service';
import { HealthEngineService } from './engines/health-engine.service';
import { RateLimitEngineService } from './engines/rate-limit-engine.service';
import { BenchmarkEngineService } from './engines/benchmark-engine.service';
import { BackgroundJobsRegistryService } from './engines/background-jobs-registry.service';
import { StructuredLoggerService } from './engines/structured-logger.service';
import { TraceEngineService } from './engines/trace-engine.service';
import { ErrorTrackerService } from './engines/error-tracker.service';
import { CapacityEngineService } from './engines/capacity-engine.service';
import { LoadTestEngineService, type LoadScenario } from './engines/load-test-engine.service';
import { PerformanceRepository } from './performance.repository';
import type { BenchmarkType, CacheNamespace } from './performance.constants';
import type { QueueName } from '../../queue/queue.module';

@Injectable()
export class PerformanceService {
  constructor(
    private readonly cache: CacheEngineService,
    private readonly queues: QueueEngineService,
    private readonly metrics: MetricsEngineService,
    private readonly health: HealthEngineService,
    private readonly rateLimit: RateLimitEngineService,
    private readonly benchmark: BenchmarkEngineService,
    private readonly jobs: BackgroundJobsRegistryService,
    private readonly logger: StructuredLoggerService,
    private readonly traces: TraceEngineService,
    private readonly errors: ErrorTrackerService,
    private readonly capacity: CapacityEngineService,
    private readonly loadTest: LoadTestEngineService,
    private readonly repo: PerformanceRepository,
  ) {}

  getOverview() {
    return Promise.all([
      this.health.extendedHealth(),
      this.queues.getOverview(),
      this.cache.getAllStats(),
      this.metrics.getAllMetricsSummary(),
      this.repo.listBudgets(),
      this.jobs.getDomainStatus(),
      this.traces.getSummary(),
      this.errors.summary(),
    ]).then(([health, queueOverview, cacheStats, liveMetrics, budgets, jobDomains, traces, errorSummary]) => ({
      health,
      queues: queueOverview,
      cache: cacheStats,
      metrics: liveMetrics,
      budgets,
      backgroundJobs: jobDomains,
      tracing: traces,
      errors: errorSummary,
    }));
  }

  getCacheDashboard() {
    return Promise.all([
      this.cache.getAllStats(),
      this.repo.listCacheInvalidations(30),
    ]).then(([namespaces, recentInvalidations]) => ({
      namespaces,
      recentInvalidations,
    }));
  }

  invalidateCache(namespace: CacheNamespace, actorId?: string) {
    return this.cache.invalidateNamespace(namespace, 'admin', actorId);
  }

  invalidateAllCache(actorId?: string) {
    return this.cache.invalidateAll(actorId);
  }

  getQueueDashboard() {
    return this.queues.getOverview();
  }

  getBackgroundJobs() {
    return this.jobs.getDomainStatus();
  }

  getFailedJobs(queueName: QueueName, limit?: number) {
    return this.queues.getFailedJobs(queueName, limit);
  }

  getDlqOverview(limitPerQueue?: number) {
    return this.queues.getDlqOverview(limitPerQueue);
  }

  retryJob(queueName: QueueName, jobId: string) {
    return this.queues.retryFailed(queueName, jobId);
  }

  retryAllFailed(queueName: QueueName, limit?: number) {
    return this.queues.retryAllFailed(queueName, limit);
  }

  removeFailedJob(queueName: QueueName, jobId: string) {
    return this.queues.removeFailedJob(queueName, jobId);
  }

  pauseQueue(queueName: QueueName) {
    return this.queues.pauseQueue(queueName);
  }

  resumeQueue(queueName: QueueName) {
    return this.queues.resumeQueue(queueName);
  }

  getMetrics(days?: number) {
    return this.metrics.getAnalytics(days ?? 7);
  }

  getTopRoutes() {
    return this.metrics.getTopRoutes();
  }

  getHealth() {
    return this.health.extendedHealth();
  }

  getObservability() {
    return {
      traces: this.traces.listRecent(50),
      traceSummary: this.traces.getSummary(),
      errors: this.errors.summary(),
      logs: this.logger.recentLogs(50),
      backgroundJobs: this.jobs.listDomains(),
    };
  }

  clearErrors() {
    return this.errors.clear();
  }

  /**
   * A browser-side failure. Persisted with a fingerprint so the admin overview
   * can group it, mirrored into the in-process tracker for the live summary,
   * and forwarded to Sentry when a DSN is configured.
   */
  async recordClientError(input: {
    message: string;
    source: string;
    path?: string;
    digest?: string;
    stack?: string;
    userAgent?: string;
  }) {
    // Numbers (ids, timings) are stripped so the same failure on different
    // products shares one fingerprint.
    const normalized = input.message.replace(/[0-9a-f]{8,}|d+/gi, '#').slice(0, 300);
    const fingerprint = createHash('sha256')
      .update(`${input.source}|${normalized}`)
      .digest('hex')
      .slice(0, 64);
    this.errors.track({
      status: 0,
      code: `client:${input.source}`,
      message: input.message,
      path: input.path,
      method: 'BROWSER',
    });
    captureException(new Error(`[client:${input.source}] ${input.message}`), {
      path: input.path,
      digest: input.digest,
      fingerprint,
      stack: input.stack,
    });
    try {
      await this.repo.insertClientError({ ...input, fingerprint });
    } catch (err) {
      this.logger.warn(`client error persist failed: ${String(err)}`, { fingerprint });
    }
    return { fingerprint };
  }

  listClientErrors(hours = 24, limit = 50) {
    const since = new Date(Date.now() - hours * 3600 * 1000);
    return this.repo.listClientErrorGroups(since, limit);
  }

  recordWebVital(name: string, value: number, path?: string) {
    return this.metrics.recordWebVital(name, value, path);
  }

  getRateLimits() {
    return this.rateLimit.listRules();
  }

  upsertRateLimit(data: {
    name: string;
    path: string;
    method?: string;
    limit: number;
    windowSeconds: number;
  }) {
    return this.rateLimit.upsertRule(data);
  }

  listBenchmarks() {
    return this.benchmark.listRuns();
  }

  runBenchmark(type: BenchmarkType, target?: string) {
    return this.benchmark.run(type, target);
  }

  runLoadTest(scenario: LoadScenario, concurrency?: number, iterations?: number) {
    return this.loadTest.runScenario(scenario, { concurrency, iterations });
  }

  getCapacityPlan() {
    return this.capacity.plan();
  }

  getBudgets() {
    return this.repo.listBudgets();
  }

  getAnalytics(days?: number) {
    return this.metrics.getAnalytics(days ?? 7);
  }
}
