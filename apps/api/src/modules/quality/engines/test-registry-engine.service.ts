import { Injectable, NotFoundException } from '@nestjs/common';
import { QualityRepository } from '../quality.repository';
import { passRate } from '../quality.constants';

/**
 * Test suite registry + run lifecycle.
 * Actual execution happens in CI/scripts; platform records results for dashboard & gates.
 */
@Injectable()
export class TestRegistryEngineService {
  constructor(private readonly repo: QualityRepository) {}

  listSuites() {
    return this.repo.listSuites();
  }

  listRuns(opts?: Parameters<QualityRepository['listRuns']>[0]) {
    return this.repo.listRuns(opts);
  }

  async startRun(input: {
    suiteSlug: string;
    triggerSource?: string;
    commitSha?: string;
    branch?: string;
    triggeredBy?: string;
  }) {
    const [suite] = await this.repo.getSuiteBySlug(input.suiteSlug);
    if (!suite) throw new NotFoundException(`Unknown suite: ${input.suiteSlug}`);
    const [run] = await this.repo.createRun({
      suiteId: suite.id,
      suiteSlug: suite.slug,
      suiteType: suite.suiteType,
      triggerSource: input.triggerSource,
      commitSha: input.commitSha,
      branch: input.branch,
      triggeredBy: input.triggeredBy,
    });
    return { run, suite };
  }

  async reportResult(
    runId: string,
    result: {
      passed: number;
      failed: number;
      skipped?: number;
      durationMs?: number;
      coveragePct?: number;
      report?: Record<string, unknown>;
    },
  ) {
    const status = result.failed > 0 ? 'failed' : 'passed';
    const [row] = await this.repo.completeRun(runId, {
      status,
      passed: result.passed,
      failed: result.failed,
      skipped: result.skipped,
      durationMs: result.durationMs,
      coveragePct: result.coveragePct != null ? String(result.coveragePct) : undefined,
      report: {
        ...result.report,
        passRate: passRate(result.passed, result.failed, result.skipped),
      },
    });

    if (status === 'failed' && result.report?.title) {
      await this.repo.createDefect({
        title: String(result.report.title),
        severity: 'high',
        source: 'test_failure',
        linkedTestSlug: row?.suiteSlug,
        metadata: result.report,
      });
    }

    return row;
  }

  /** Record an already-finished CI suite without prior start */
  async ingestCiResult(input: {
    suiteSlug: string;
    suiteType: string;
    passed: number;
    failed: number;
    skipped?: number;
    durationMs?: number;
    coveragePct?: number;
    commitSha?: string;
    branch?: string;
    report?: Record<string, unknown>;
  }) {
    const [suite] = await this.repo.getSuiteBySlug(input.suiteSlug);
    const [run] = await this.repo.createRun({
      suiteId: suite?.id,
      suiteSlug: input.suiteSlug,
      suiteType: input.suiteType,
      triggerSource: 'ci',
      commitSha: input.commitSha,
      branch: input.branch,
    });
    return this.reportResult(run!.id, input);
  }
}
