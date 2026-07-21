import { Injectable } from '@nestjs/common';
import { QualityRepository } from '../quality.repository';
import { DEFAULT_COVERAGE_THRESHOLDS } from '../quality.constants';

@Injectable()
export class CoverageEngineService {
  constructor(private readonly repo: QualityRepository) {}

  async record(input: {
    scope: string;
    linesPct: number;
    branchesPct?: number;
    functionsPct?: number;
    statementsPct?: number;
    thresholdPct?: number;
    commitSha?: string;
    details?: Record<string, unknown>;
  }) {
    const threshold = input.thresholdPct ?? DEFAULT_COVERAGE_THRESHOLDS.lines;
    const passedGate = input.linesPct >= threshold;
    const [row] = await this.repo.insertCoverage({
      scope: input.scope,
      linesPct: String(input.linesPct),
      branchesPct: input.branchesPct != null ? String(input.branchesPct) : undefined,
      functionsPct: input.functionsPct != null ? String(input.functionsPct) : undefined,
      statementsPct: input.statementsPct != null ? String(input.statementsPct) : undefined,
      thresholdPct: String(threshold),
      passedGate,
      details: input.details,
      commitSha: input.commitSha,
    });
    return { ...row, passedGate, threshold };
  }

  latest(scope?: string) {
    return this.repo.latestCoverage(scope);
  }

  thresholds() {
    return DEFAULT_COVERAGE_THRESHOLDS;
  }
}
