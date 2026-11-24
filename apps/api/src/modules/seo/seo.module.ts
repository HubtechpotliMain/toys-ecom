import { Module, forwardRef } from '@nestjs/common';
import { SeoController } from './seo.controller';
import { SeoRepository } from './seo.repository';
import { SeoService } from './seo.service';
import { MetaEngineService } from './engines/meta-engine.service';
import { SchemaEngineService } from './engines/schema-engine.service';
import { SlugManagerService } from './engines/slug-manager.service';
import { SeoAuditService } from './engines/seo-audit.service';
import { SitemapEngineService } from './engines/sitemap-engine.service';
import { SeoJobsService } from './engines/seo-jobs.service';
import { SeoControlCenterService } from './engines/seo-control-center.service';
import { PerformanceModule } from '../performance/performance.module';
import { SeoHealthService } from './health/seo-health.service';
import { ProductSeoScoreService } from './quality/product-seo-score.service';
import { GoogleSeoService } from './google/google-seo.service';
import { SeoEntitySearchService } from './entities/seo-entity-search.service';
import { AlertNotifyService } from '../analytics/engines/alert-notify.service';

@Module({
  imports: [forwardRef(() => PerformanceModule)],
  controllers: [SeoController],
  providers: [
    SeoService,
    SeoRepository,
    MetaEngineService,
    SchemaEngineService,
    SlugManagerService,
    SeoAuditService,
    SitemapEngineService,
    SeoJobsService,
    SeoControlCenterService,
    SeoHealthService,
    ProductSeoScoreService,
    GoogleSeoService,
    SeoEntitySearchService,
    // Stateless fan-out to the alert channels; it only needs the database.
    AlertNotifyService,
  ],
  exports: [
    SeoService,
    MetaEngineService,
    SchemaEngineService,
    SlugManagerService,
    SeoAuditService,
    SitemapEngineService,
    SeoJobsService,
  ],
})
export class SeoModule {}
