import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../../config/config.service';
import { PerformanceRepository } from '../performance.repository';
import { avg, percentile } from '../performance.constants';

export type LoadScenario =
  | 'health_burst'
  | 'catalog_burst'
  | 'search_burst'
  | 'mixed_burst';

export type LoadTestResult = {
  scenario: LoadScenario;
  concurrency: number;
  iterations: number;
  success: number;
  failed: number;
  avgMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  rps: number;
  withinBudget: boolean;
  budgetMs: number;
  samples: number[];
};

/**
 * Phase 17.6 — in-process concurrent load simulator (no external k6 required).
 * Suitable for CI regression + admin-triggered stress checks.
 */
@Injectable()
export class LoadTestEngineService {
  private readonly logger = new Logger(LoadTestEngineService.name);

  constructor(
    private readonly config: AppConfigService,
    private readonly repo: PerformanceRepository,
  ) {}

  async runScenario(
    scenario: LoadScenario,
    opts?: { concurrency?: number; iterations?: number },
  ) {
    const concurrency = Math.min(Math.max(opts?.concurrency ?? 20, 1), 200);
    const iterations = Math.min(Math.max(opts?.iterations ?? 50, 1), 500);
    const [run] = await this.repo.createBenchmarkRun(`load:${scenario}`, `${concurrency}x${iterations}`);
    if (!run) throw new Error('Failed to create load test run');

    const started = Date.now();
    try {
      const result = await this.execute(scenario, concurrency, iterations);
      await this.repo.completeBenchmarkRun(run.id, {
        status: 'completed',
        durationMs: Date.now() - started,
        result: result as unknown as Record<string, unknown>,
      });
      return { id: run.id, ...result, status: 'completed' as const };
    } catch (err) {
      await this.repo.completeBenchmarkRun(run.id, {
        status: 'failed',
        durationMs: Date.now() - started,
        result: {},
        errorMessage: String(err),
      });
      throw err;
    }
  }

  private async execute(
    scenario: LoadScenario,
    concurrency: number,
    iterations: number,
  ): Promise<LoadTestResult> {
    const base = this.config.apiUrl.replace(/\/$/, '');
    const urls = this.urlsFor(scenario, base);
    const budgetMs = scenario === 'search_burst' ? 100 : scenario === 'health_burst' ? 200 : 500;

    const latencies: number[] = [];
    let success = 0;
    let failed = 0;
    const wallStart = Date.now();

    let cursor = 0;
    const workers = Array.from({ length: concurrency }, async () => {
      while (cursor < iterations) {
        const i = cursor++;
        if (i >= iterations) break;
        const url = urls[i % urls.length]!;
        const t0 = Date.now();
        try {
          const res = await fetch(url, {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(10_000),
          });
          latencies.push(Date.now() - t0);
          if (res.ok) success++;
          else failed++;
        } catch {
          latencies.push(Date.now() - t0);
          failed++;
        }
      }
    });

    await Promise.all(workers);
    const wallMs = Math.max(1, Date.now() - wallStart);
    const p95 = percentile(latencies, 95);

    const result: LoadTestResult = {
      scenario,
      concurrency,
      iterations,
      success,
      failed,
      avgMs: Math.round(avg(latencies) * 100) / 100,
      p50Ms: percentile(latencies, 50),
      p95Ms: p95,
      p99Ms: percentile(latencies, 99),
      rps: Math.round((iterations / wallMs) * 1000 * 100) / 100,
      withinBudget: p95 <= budgetMs && failed === 0,
      budgetMs,
      samples: latencies.slice(0, 20),
    };

    this.logger.log(
      `Load ${scenario}: p95=${result.p95Ms}ms rps=${result.rps} ok=${success}/${iterations}`,
    );
    return result;
  }

  private urlsFor(scenario: LoadScenario, base: string): string[] {
    switch (scenario) {
      case 'health_burst':
        return [`${base}/v1/health`];
      case 'catalog_burst':
        return [
          `${base}/v1/categories`,
          `${base}/v1/brands`,
          `${base}/v1/products?limit=20&page=1`,
          `${base}/v1/collections`,
        ];
      case 'search_burst':
        return [
          `${base}/v1/search?q=toy&limit=20`,
          `${base}/v1/search?q=lego&limit=20`,
          `${base}/v1/search?q=puzzle&limit=10`,
        ];
      case 'mixed_burst':
        return [
          `${base}/v1/health`,
          `${base}/v1/categories`,
          `${base}/v1/products?limit=12`,
          `${base}/v1/search?q=toy&limit=10`,
        ];
      default:
        return [`${base}/v1/health`];
    }
  }
}
