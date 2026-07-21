import { forwardRef, Module } from '@nestjs/common';
import { CatalogController } from './catalog.controller';
import { CatalogRepository } from './catalog.repository';
import { CatalogService } from './catalog.service';
import { CatalogCacheService } from './catalog-cache.service';
import { PerformanceModule } from '../performance/performance.module';
import { ReviewsModule } from '../reviews/reviews.module';
import { PricingModule } from '../pricing/pricing.module';
import { SettingsModule } from '../settings/settings.module';
import { ProductAnalyticsModule } from '../plm/intelligence/product-analytics.module';
import { SearchModule } from '../search/search.module';
import { CxModule } from '../cx/cx.module';

@Module({
  imports: [
    PerformanceModule,
    ReviewsModule,
    forwardRef(() => PricingModule),
    SettingsModule,
    forwardRef(() => ProductAnalyticsModule),
    forwardRef(() => SearchModule),
    forwardRef(() => CxModule),
  ],
  controllers: [CatalogController],
  providers: [CatalogService, CatalogRepository, CatalogCacheService],
  exports: [CatalogService, CatalogRepository],
})
export class CatalogModule {}
