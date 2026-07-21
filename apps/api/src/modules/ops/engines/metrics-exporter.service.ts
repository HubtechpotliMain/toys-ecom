import { Injectable } from '@nestjs/common';
import { OpsRepository } from '../ops.repository';
import { OPS_SLO } from '../ops.constants';

/** Emits Prometheus text exposition format for scrape targets. */
@Injectable()
export class MetricsExporterService {
  constructor(private readonly repo: OpsRepository) {}

  async prometheusText(): Promise<string> {
    const [deploys, backups, alerts, openIncidents, health] = await Promise.all([
      this.repo.listDeployments({ limit: 20 }),
      this.repo.listBackups({ limit: 20 }),
      this.repo.listAlerts({ status: 'firing', limit: 100 }),
      this.repo.openIncidents(),
      this.repo.latestHealth(process.env.OPS_ENVIRONMENT || 'production'),
    ]);

    const successDeploys = deploys.filter((d) => d.status === 'success').length;
    const failedDeploys = deploys.filter((d) => d.status === 'failed').length;
    const verifiedBackups = backups.filter((b) => b.verified).length;
    const healthStatus = health[0]?.overallStatus ?? 'unknown';
    const healthGauge = healthStatus === 'healthy' ? 1 : healthStatus === 'degraded' ? 0.5 : 0;

    const lines = [
      '# HELP ops_slo_availability_target Target availability percent',
      '# TYPE ops_slo_availability_target gauge',
      `ops_slo_availability_target ${OPS_SLO.availabilityPct}`,
      '# HELP ops_deployments_success_total Recent successful deployments (window)',
      '# TYPE ops_deployments_success_total gauge',
      `ops_deployments_success_total ${successDeploys}`,
      '# HELP ops_deployments_failed_total Recent failed deployments (window)',
      '# TYPE ops_deployments_failed_total gauge',
      `ops_deployments_failed_total ${failedDeploys}`,
      '# HELP ops_backups_verified Recent verified backups',
      '# TYPE ops_backups_verified gauge',
      `ops_backups_verified ${verifiedBackups}`,
      '# HELP ops_alerts_firing Firing alerts',
      '# TYPE ops_alerts_firing gauge',
      `ops_alerts_firing ${alerts.length}`,
      '# HELP ops_incidents_open Open incidents',
      '# TYPE ops_incidents_open gauge',
      `ops_incidents_open ${openIncidents.length}`,
      '# HELP ops_health_status 1=healthy 0.5=degraded 0=down',
      '# TYPE ops_health_status gauge',
      `ops_health_status ${healthGauge}`,
      '# HELP ops_process_uptime_seconds Process uptime',
      '# TYPE ops_process_uptime_seconds counter',
      `ops_process_uptime_seconds ${Math.floor(process.uptime())}`,
    ];

    return lines.join('\n') + '\n';
  }
}
