import { Module } from '@nestjs/common';
import { OpsController } from './ops.controller';
import { OpsService } from './ops.service';
import { OpsRepository } from './ops.repository';
import { DeploymentEngineService } from './engines/deployment-engine.service';
import { BackupEngineService } from './engines/backup-engine.service';
import { IncidentEngineService } from './engines/incident-engine.service';
import { AlertEngineService } from './engines/alert-engine.service';
import { HealthAggregatorService } from './engines/health-aggregator.service';
import { MetricsExporterService } from './engines/metrics-exporter.service';
import { OpsDashboardEngineService } from './engines/ops-dashboard-engine.service';

@Module({
  controllers: [OpsController],
  providers: [
    OpsService,
    OpsRepository,
    DeploymentEngineService,
    BackupEngineService,
    IncidentEngineService,
    AlertEngineService,
    HealthAggregatorService,
    MetricsExporterService,
    OpsDashboardEngineService,
  ],
  exports: [OpsService, DeploymentEngineService, BackupEngineService, AlertEngineService],
})
export class OpsModule {}
