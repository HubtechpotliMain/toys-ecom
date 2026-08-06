import { Module, forwardRef } from '@nestjs/common';
import { PlmController } from './plm.controller';
import { PlmService } from './plm.service';
import { PlmRepository } from './plm.repository';
import { CatalogModule } from '../catalog/catalog.module';
import { InventoryModule } from '../inventory/inventory.module';
import { SettingsModule } from '../settings/settings.module';
import { PricingModule } from '../pricing/pricing.module';
import { RecommendationsModule } from '../recommendations/recommendations.module';
import { PimModule } from '../pim/pim.module';
import { PlmGovernanceRepository } from './governance/plm-governance.repository';
import { AdminNotificationService } from './governance/admin-notification.service';
import { ProductQualityService } from './governance/product-quality.service';
import { ProductVersionService } from './governance/product-version.service';
import { ProductWorkflowService } from './governance/product-workflow.service';
import { ProductPublishingService } from './governance/product-publishing.service';
import { ProductActivityService } from './governance/product-activity.service';
import { BulkOperationService } from './governance/bulk-operation.service';
import { ProductAnalyticsModule } from './intelligence/product-analytics.module';
import { ProductAnalyticsRepository } from './intelligence/product-analytics.repository';
import { ProductRelationshipRepository } from './intelligence/product-relationship.repository';
import { ProductRelationshipService } from './intelligence/product-relationship.service';
import { ImportExportRepository } from './intelligence/import-export.repository';
import { ImportExportService } from './intelligence/import-export.service';
import { ProductValidationService } from './intelligence/product-validation.service';

@Module({
  imports: [
    forwardRef(() => CatalogModule),
    InventoryModule,
    SettingsModule,
    forwardRef(() => PricingModule),
    forwardRef(() => RecommendationsModule),
    forwardRef(() => ProductAnalyticsModule),
    forwardRef(() => PimModule),
  ],
  controllers: [PlmController],
  providers: [
    PlmService,
    PlmRepository,
    PlmGovernanceRepository,
    AdminNotificationService,
    ProductQualityService,
    ProductVersionService,
    ProductWorkflowService,
    ProductPublishingService,
    ProductActivityService,
    BulkOperationService,
    ProductAnalyticsRepository,
    ProductRelationshipRepository,
    ProductRelationshipService,
    ImportExportRepository,
    ImportExportService,
    ProductValidationService,
  ],
  exports: [PlmService, ProductQualityService, ProductValidationService],
})
export class PlmModule {}
