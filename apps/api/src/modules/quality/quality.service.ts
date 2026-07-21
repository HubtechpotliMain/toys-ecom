import { Injectable } from '@nestjs/common';
import { QualityRepository } from './quality.repository';
import { TestRegistryEngineService } from './engines/test-registry-engine.service';
import { CoverageEngineService } from './engines/coverage-engine.service';
import { QualityGateEngineService } from './engines/quality-gate-engine.service';
import { ContractEngineService } from './engines/contract-engine.service';
import { AccessibilityEngineService } from './engines/accessibility-engine.service';
import { QualityDashboardEngineService } from './engines/quality-dashboard-engine.service';
import type { GateInput } from './engines/quality-gate-engine.service';

@Injectable()
export class QualityService {
  constructor(
    private readonly repo: QualityRepository,
    private readonly registry: TestRegistryEngineService,
    private readonly coverage: CoverageEngineService,
    private readonly gates: QualityGateEngineService,
    private readonly contracts: ContractEngineService,
    private readonly a11y: AccessibilityEngineService,
    private readonly dashboard: QualityDashboardEngineService,
  ) {}

  getDashboard() {
    return this.dashboard.getDashboard();
  }

  listSuites() {
    return this.registry.listSuites();
  }

  listRuns(opts?: Parameters<TestRegistryEngineService['listRuns']>[0]) {
    return this.registry.listRuns(opts);
  }

  startRun(...args: Parameters<TestRegistryEngineService['startRun']>) {
    return this.registry.startRun(...args);
  }

  reportResult(...args: Parameters<TestRegistryEngineService['reportResult']>) {
    return this.registry.reportResult(...args);
  }

  ingestCiResult(...args: Parameters<TestRegistryEngineService['ingestCiResult']>) {
    return this.registry.ingestCiResult(...args);
  }

  recordCoverage(...args: Parameters<CoverageEngineService['record']>) {
    return this.coverage.record(...args);
  }

  listCoverage(scope?: string) {
    return this.coverage.latest(scope);
  }

  coverageThresholds() {
    return this.coverage.thresholds();
  }

  evaluateGate(input: GateInput) {
    return this.gates.evaluate(input);
  }

  listGates() {
    return this.gates.history();
  }

  listContracts() {
    return this.contracts.list();
  }

  validateContract(...args: Parameters<ContractEngineService['validate']>) {
    return this.contracts.validate(...args);
  }

  validateAllContracts(...args: Parameters<ContractEngineService['validateAll']>) {
    return this.contracts.validateAll(...args);
  }

  ingestA11y(...args: Parameters<AccessibilityEngineService['ingestA11yReport']>) {
    return this.a11y.ingestA11yReport(...args);
  }

  ingestVisual(...args: Parameters<AccessibilityEngineService['ingestVisualReport']>) {
    return this.a11y.ingestVisualReport(...args);
  }

  ingestLighthouse(...args: Parameters<AccessibilityEngineService['ingestLighthouse']>) {
    return this.a11y.ingestLighthouse(...args);
  }

  e2eJourneys() {
    return this.a11y.journeys();
  }

  visualPages() {
    return this.a11y.visualPages();
  }

  listDefects(status?: string) {
    return this.repo.listDefects(status);
  }

  createDefect(...args: Parameters<QualityRepository['createDefect']>) {
    return this.repo.createDefect(...args);
  }

  resolveDefect(id: string) {
    return this.repo.resolveDefect(id);
  }

  listBudgets() {
    return this.repo.listBudgets();
  }

  getPerformanceReport() {
    return {
      note: 'Load & latency executed via Performance Platform + load-test CLI',
      loadScript: 'apps/api/scripts/load-test/run.mjs',
      scenarios: ['health_burst', 'catalog_burst', 'search_burst', 'mixed_burst'],
      budgets: this.repo.listBudgets(),
    };
  }

  getSecurityReport() {
    return {
      note: 'OWASP & security scans via Security Platform + owasp-checklist',
      checklistScript: 'apps/api/scripts/security/owasp-checklist.mjs',
      workflow: '.github/workflows/security-owasp.yml',
    };
  }
}
