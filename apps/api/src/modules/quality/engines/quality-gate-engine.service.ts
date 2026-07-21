import { Injectable } from '@nestjs/common';
import { QualityRepository } from '../quality.repository';
import {
  DEPLOYMENT_GATE_NAME,
  QUALITY_GATE_CHECKS,
  gateScore,
  type QualityGateCheck,
} from '../quality.constants';

export interface GateInput {
  checks: Partial<Record<QualityGateCheck, boolean>>;
  commitSha?: string;
  branch?: string;
  blocking?: boolean;
  gateName?: string;
  extras?: Record<string, unknown>;
}

/**
 * Deployment quality gate — blocks merge/deploy when required checks fail.
 */
@Injectable()
export class QualityGateEngineService {
  constructor(private readonly repo: QualityRepository) {}

  requiredChecks() {
    return QUALITY_GATE_CHECKS;
  }

  async evaluate(input: GateInput) {
    const checks: Record<string, boolean> = {};
    for (const key of QUALITY_GATE_CHECKS) {
      checks[key] = Boolean(input.checks[key]);
    }
    const score = gateScore(checks);
    const allPassed = QUALITY_GATE_CHECKS.every((k) => checks[k]);
    const status = allPassed ? 'passed' : 'failed';
    const blocking = input.blocking ?? true;

    const [row] = await this.repo.insertGate({
      gateName: input.gateName ?? DEPLOYMENT_GATE_NAME,
      status,
      score: String(score),
      blocking,
      checks: { ...checks, ...(input.extras ?? {}) },
      commitSha: input.commitSha,
      branch: input.branch,
    });

    return {
      id: row?.id,
      status,
      score,
      blocking,
      allowDeploy: allPassed || !blocking,
      checks,
      message: allPassed
        ? 'Quality gate passed — ready for deployment'
        : `Quality gate failed: ${QUALITY_GATE_CHECKS.filter((k) => !checks[k]).join(', ')}`,
    };
  }

  history(limit = 20) {
    return this.repo.latestGates(limit);
  }
}
