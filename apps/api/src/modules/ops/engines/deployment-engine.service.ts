import { Injectable } from '@nestjs/common';
import { OpsRepository } from '../ops.repository';
import { DEPLOY_STRATEGIES, deploymentDurationMs } from '../ops.constants';

@Injectable()
export class DeploymentEngineService {
  constructor(private readonly repo: OpsRepository) {}

  list(opts?: Parameters<OpsRepository['listDeployments']>[0]) {
    return this.repo.listDeployments(opts);
  }

  async start(input: {
    environment: string;
    service: string;
    strategy?: string;
    version?: string;
    commitSha?: string;
    branch?: string;
    imageTag?: string;
    triggeredBy?: string;
    triggerSource?: string;
    metadata?: Record<string, unknown>;
  }) {
    const strategy = DEPLOY_STRATEGIES.includes(input.strategy as never)
      ? input.strategy!
      : 'rolling';
    const [prev] = await this.repo.latestSuccessful(input.environment, input.service);
    const [row] = await this.repo.createDeployment({
      ...input,
      strategy,
      status: 'deploying',
      previousDeploymentId: prev?.id,
    });
    return row;
  }

  async complete(
    id: string,
    input: {
      status: 'success' | 'failed' | 'rolled_back';
      verification?: Record<string, unknown>;
      metadata?: Record<string, unknown>;
      imageTag?: string;
    },
  ) {
    const [existing] = await this.repo.getDeployment(id);
    const finishedAt = new Date();
    const durationMs = deploymentDurationMs(existing?.startedAt, finishedAt);
    const [row] = await this.repo.updateDeployment(id, {
      status: input.status,
      finishedAt,
      durationMs,
      verification: input.verification ?? {},
      metadata: { ...(existing?.metadata as object), ...(input.metadata ?? {}) },
      imageTag: input.imageTag,
    });
    return row;
  }

  async rollback(input: {
    environment: string;
    service: string;
    triggeredBy?: string;
    reason?: string;
  }) {
    const [prev] = await this.repo.latestSuccessful(input.environment, input.service);
    if (!prev) {
      return { ok: false as const, error: 'No successful deployment to roll back to' };
    }
    const [row] = await this.repo.createDeployment({
      environment: input.environment,
      service: input.service,
      strategy: prev.strategy,
      status: 'deploying',
      version: prev.version ?? undefined,
      commitSha: prev.commitSha ?? undefined,
      branch: prev.branch ?? undefined,
      imageTag: prev.imageTag ?? undefined,
      triggeredBy: input.triggeredBy ?? 'rollback',
      triggerSource: 'rollback',
      previousDeploymentId: prev.id,
      rollbackOf: prev.id,
      metadata: { reason: input.reason ?? 'manual_rollback', targetDeploymentId: prev.id },
    });
    return { ok: true as const, deployment: row, target: prev };
  }

  /** Strategies supported for zero-downtime */
  strategies() {
    return {
      rolling: { zeroDowntime: true, notes: 'Railway / container rolling' },
      'blue-green': { zeroDowntime: true, notes: 'Swap traffic after verify' },
      canary: { zeroDowntime: true, notes: 'Percentage traffic shift' },
    };
  }
}
