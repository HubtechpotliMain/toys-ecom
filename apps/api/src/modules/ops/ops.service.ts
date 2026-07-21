import { Injectable } from '@nestjs/common';
import { OpsRepository } from './ops.repository';
import { DeploymentEngineService } from './engines/deployment-engine.service';
import { BackupEngineService } from './engines/backup-engine.service';
import { IncidentEngineService } from './engines/incident-engine.service';
import { AlertEngineService } from './engines/alert-engine.service';
import { HealthAggregatorService } from './engines/health-aggregator.service';
import { MetricsExporterService } from './engines/metrics-exporter.service';
import { OpsDashboardEngineService } from './engines/ops-dashboard-engine.service';

@Injectable()
export class OpsService {
  constructor(
    private readonly repo: OpsRepository,
    private readonly deployments: DeploymentEngineService,
    private readonly backups: BackupEngineService,
    private readonly incidents: IncidentEngineService,
    private readonly alerts: AlertEngineService,
    private readonly health: HealthAggregatorService,
    private readonly metrics: MetricsExporterService,
    private readonly dashboard: OpsDashboardEngineService,
  ) {}

  getDashboard() {
    return this.dashboard.getDashboard();
  }

  listEnvironments() {
    return this.repo.listEnvironments();
  }

  listDeployments(...args: Parameters<DeploymentEngineService['list']>) {
    return this.deployments.list(...args);
  }

  startDeployment(...args: Parameters<DeploymentEngineService['start']>) {
    return this.deployments.start(...args);
  }

  completeDeployment(...args: Parameters<DeploymentEngineService['complete']>) {
    return this.deployments.complete(...args);
  }

  rollback(...args: Parameters<DeploymentEngineService['rollback']>) {
    return this.deployments.rollback(...args);
  }

  deployStrategies() {
    return this.deployments.strategies();
  }

  listBackups(...args: Parameters<BackupEngineService['list']>) {
    return this.backups.list(...args);
  }

  startBackup(...args: Parameters<BackupEngineService['start']>) {
    return this.backups.start(...args);
  }

  completeBackup(...args: Parameters<BackupEngineService['complete']>) {
    return this.backups.complete(...args);
  }

  verifyBackup(...args: Parameters<BackupEngineService['verify']>) {
    return this.backups.verify(...args);
  }

  backupPolicy() {
    return this.backups.schedulePolicy();
  }

  listIncidents(...args: Parameters<IncidentEngineService['list']>) {
    return this.incidents.list(...args);
  }

  createIncident(...args: Parameters<IncidentEngineService['create']>) {
    return this.incidents.create(...args);
  }

  acknowledgeIncident(...args: Parameters<IncidentEngineService['acknowledge']>) {
    return this.incidents.acknowledge(...args);
  }

  resolveIncident(...args: Parameters<IncidentEngineService['resolve']>) {
    return this.incidents.resolve(...args);
  }

  listAlerts(...args: Parameters<AlertEngineService['list']>) {
    return this.alerts.list(...args);
  }

  fireAlert(...args: Parameters<AlertEngineService['fire']>) {
    return this.alerts.fire(...args);
  }

  resolveAlert(...args: Parameters<AlertEngineService['resolve']>) {
    return this.alerts.resolve(...args);
  }

  alertCatalog() {
    return this.alerts.catalog();
  }

  probeHealth(...args: Parameters<HealthAggregatorService['probe']>) {
    return this.health.probe(...args);
  }

  prometheusMetrics() {
    return this.metrics.prometheusText();
  }
}
