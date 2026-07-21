import { Injectable } from '@nestjs/common';
import { QualityRepository } from '../quality.repository';
import { CoverageEngineService } from './coverage-engine.service';
import { QualityGateEngineService } from './quality-gate-engine.service';
import { TestRegistryEngineService } from './test-registry-engine.service';
import { ContractEngineService } from './contract-engine.service';
import { passRate } from '../quality.constants';

@Injectable()
export class QualityDashboardEngineService {
  constructor(
    private readonly repo: QualityRepository,
    private readonly coverage: CoverageEngineService,
    private readonly gates: QualityGateEngineService,
    private readonly registry: TestRegistryEngineService,
    private readonly contracts: ContractEngineService,
  ) {}

  async getDashboard() {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const [runsTotal, runsFailed, openDefects, suiteCount] = await this.repo.overviewCounts(since);
    const recentRuns = await this.registry.listRuns({ limit: 20, since });
    const coverage = await this.coverage.latest();
    const gates = await this.gates.history(10);
    const budgets = await this.repo.listBudgets();
    const contractList = await this.contracts.list();
    const defects = await this.repo.listDefects('open');

    const passed = recentRuns.filter((r) => r.status === 'passed').length;
    const failed = recentRuns.filter((r) => r.status === 'failed').length;
    const latestCoverage = coverage[0];
    const latestGate = gates[0];

    return {
      windowDays: 7,
      suitesActive: suiteCount[0]?.count ?? 0,
      runs7d: runsTotal[0]?.count ?? 0,
      failedRuns7d: runsFailed[0]?.count ?? 0,
      openDefects: openDefects[0]?.count ?? 0,
      passRate: passRate(passed, failed),
      latestCoverage: latestCoverage
        ? {
            scope: latestCoverage.scope,
            linesPct: Number(latestCoverage.linesPct),
            passedGate: latestCoverage.passedGate,
          }
        : null,
      latestGate: latestGate
        ? {
            status: latestGate.status,
            score: latestGate.score ? Number(latestGate.score) : null,
            checks: latestGate.checks,
          }
        : null,
      deploymentReady: latestGate?.status === 'passed',
      budgets,
      contracts: {
        total: contractList.length,
        passed: contractList.filter((c) => c.lastStatus === 'passed').length,
        failed: contractList.filter((c) => c.lastStatus === 'failed').length,
      },
      recentRuns: recentRuns.slice(0, 10),
      openDefectList: defects.slice(0, 10),
      pipeline: [
        'Developer Push',
        'GitHub Actions',
        'Lint & Typecheck',
        'Unit / Integration / API',
        'Playwright E2E',
        'Visual / A11y / Security / Perf',
        'Coverage Report',
        'Quality Gate',
        'Merge & Deploy',
      ],
    };
  }
}
