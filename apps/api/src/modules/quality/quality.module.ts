import { Module } from '@nestjs/common';
import { QualityController } from './quality.controller';
import { QualityService } from './quality.service';
import { QualityRepository } from './quality.repository';
import { TestRegistryEngineService } from './engines/test-registry-engine.service';
import { CoverageEngineService } from './engines/coverage-engine.service';
import { QualityGateEngineService } from './engines/quality-gate-engine.service';
import { ContractEngineService } from './engines/contract-engine.service';
import { AccessibilityEngineService } from './engines/accessibility-engine.service';
import { QualityDashboardEngineService } from './engines/quality-dashboard-engine.service';

@Module({
  controllers: [QualityController],
  providers: [
    QualityService,
    QualityRepository,
    TestRegistryEngineService,
    CoverageEngineService,
    QualityGateEngineService,
    ContractEngineService,
    AccessibilityEngineService,
    QualityDashboardEngineService,
  ],
  exports: [
    QualityService,
    TestRegistryEngineService,
    CoverageEngineService,
    QualityGateEngineService,
    ContractEngineService,
  ],
})
export class QualityModule {}
