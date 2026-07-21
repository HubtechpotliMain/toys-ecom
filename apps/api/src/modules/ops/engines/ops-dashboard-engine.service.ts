import { Injectable } from '@nestjs/common';
import { OpsRepository } from '../ops.repository';
import { OPS_SLO } from '../ops.constants';
import { DeploymentEngineService } from './deployment-engine.service';

@Injectable()
export class OpsDashboardEngineService {
  constructor(
    private readonly repo: OpsRepository,
    private readonly deployments: DeploymentEngineService,
  ) {}

  async getDashboard() {
    const [environments, deploys, backups, incidents, alerts, health] = await Promise.all([
      this.repo.listEnvironments(),
      this.repo.listDeployments({ limit: 10 }),
      this.repo.listBackups({ limit: 10 }),
      this.repo.openIncidents(),
      this.repo.listAlerts({ status: 'firing', limit: 20 }),
      this.repo.latestHealth(process.env.OPS_ENVIRONMENT || 'production'),
    ]);

    const lastDeploy = deploys[0] ?? null;
    const lastBackup = backups[0] ?? null;

    return {
      slo: OPS_SLO,
      environments: environments.length,
      lastDeploy: lastDeploy
        ? {
            id: lastDeploy.id,
            service: lastDeploy.service,
            environment: lastDeploy.environment,
            status: lastDeploy.status,
            commitSha: lastDeploy.commitSha,
            createdAt: lastDeploy.createdAt,
          }
        : null,
      lastBackup: lastBackup
        ? {
            id: lastBackup.id,
            type: lastBackup.backupType,
            status: lastBackup.status,
            verified: lastBackup.verified,
            createdAt: lastBackup.createdAt,
          }
        : null,
      openIncidents: incidents.length,
      firingAlerts: alerts.length,
      health: health[0]
        ? { status: health[0].overallStatus, checks: health[0].checks, at: health[0].createdAt }
        : null,
      deploymentStrategies: this.deployments.strategies(),
      pipeline: [
        'ci',
        'quality-gate',
        'container-build',
        'deploy',
        'verify',
        'monitor',
        'backup',
      ],
    };
  }
}
