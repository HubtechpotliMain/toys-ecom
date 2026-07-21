import { Inject, Injectable, Logger } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { createDatabase } from '@repo/database';
import { AppConfigService } from '../../../config/config.service';
import { DRIZZLE } from '../../../common/constants';
import { PerformanceRepository } from '../performance.repository';
import { CacheEngineService } from './cache-engine.service';
import { QueueEngineService } from './queue-engine.service';
import type { BenchmarkType } from '../performance.constants';

@Injectable()
export class BenchmarkEngineService {
  private readonly logger = new Logger(BenchmarkEngineService.name);

  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly config: AppConfigService,
    private readonly repo: PerformanceRepository,
    private readonly cache: CacheEngineService,
    private readonly queues: QueueEngineService,
  ) {}

  listRuns() {
    return this.repo.listBenchmarkRuns();
  }

  async run(type: BenchmarkType, target?: string) {
    const [run] = await this.repo.createBenchmarkRun(type, target);
    if (!run) throw new Error('Failed to create benchmark run');
    const started = Date.now();
    try {
      const result = await this.execute(type, target);
      const durationMs = Date.now() - started;
      await this.repo.completeBenchmarkRun(run.id, {
        status: 'completed',
        durationMs,
        result,
      });
      return { id: run.id, type, durationMs, result, status: 'completed' };
    } catch (err) {
      const durationMs = Date.now() - started;
      await this.repo.completeBenchmarkRun(run.id, {
        status: 'failed',
        durationMs,
        result: {},
        errorMessage: String(err),
      });
      throw err;
    }
  }

  private async execute(type: BenchmarkType, target?: string) {
    switch (type) {
      case 'db_ping':
        return this.benchmarkDbPing();
      case 'api_health':
        return this.benchmarkApiHealth();
      case 'search_stress':
        return this.benchmarkSearch(target ?? 'toy');
      case 'cache_warm':
        return this.benchmarkCacheWarm();
      case 'queue_drain':
        return this.benchmarkQueueStatus();
      default:
        throw new Error(`Unknown benchmark: ${type}`);
    }
  }

  private async benchmarkDbPing() {
    const iterations = 10;
    const latencies: number[] = [];
    for (let i = 0; i < iterations; i++) {
      const start = Date.now();
      await this.drizzle.db.execute(sql`SELECT 1`);
      latencies.push(Date.now() - start);
    }
    const avg = latencies.reduce((a, b) => a + b, 0) / latencies.length;
    return { iterations, avgMs: Math.round(avg * 100) / 100, latencies };
  }

  private async benchmarkApiHealth() {
    const url = `${this.config.apiUrl}/v1/health`;
    const start = Date.now();
    const res = await fetch(url);
    const body = await res.json();
    return { status: res.status, latencyMs: Date.now() - start, body };
  }

  private async benchmarkSearch(query: string) {
    const url = `${this.config.apiUrl}/v1/search?q=${encodeURIComponent(query)}&limit=20`;
    const iterations = 5;
    const latencies: number[] = [];
    for (let i = 0; i < iterations; i++) {
      const start = Date.now();
      const res = await fetch(url);
      await res.text();
      latencies.push(Date.now() - start);
      if (!res.ok) this.logger.warn(`Search benchmark iteration ${i} → ${res.status}`);
    }
    const avg = latencies.reduce((a, b) => a + b, 0) / latencies.length;
    return {
      query,
      iterations,
      avgMs: Math.round(avg * 100) / 100,
      maxMs: Math.max(...latencies),
      minMs: Math.min(...latencies),
      budgetMs: 100,
      withinBudget: avg < 100,
    };
  }

  private async benchmarkCacheWarm() {
    const stats = await this.cache.getAllStats();
    const totalKeys = stats.reduce((n, s) => n + (s?.keyCount ?? 0), 0);
    return { namespaces: stats.length, totalKeys, stats };
  }

  private async benchmarkQueueStatus() {
    return this.queues.getOverview();
  }
}
