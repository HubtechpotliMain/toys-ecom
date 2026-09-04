import { forwardRef, Module } from '@nestjs/common';
import { CatalogController } from './catalog.controller';
import { CatalogRepository } from './catalog.repository';
import { CatalogService } from './catalog.service';
import { CatalogCacheService } from './catalog-cache.service';
import { ProductViewTrackingService } from './product-view-tracking.service';
import { PerformanceModule } from '../performance/performance.module';
import { ReviewsModule } from '../reviews/reviews.module';
import { PricingModule } from '../pricing/pricing.module';
import { SettingsModule } from '../settings/settings.module';
import { ProductAnalyticsModule } from '../plm/intelligence/product-analytics.module';
import { SearchModule } from '../search/search.module';
import { CxModule } from '../cx/cx.module';
import { PimModule } from '../pim/pim.module';
import { SeoModule } from '../seo/seo.module';

@Module({
  imports: [
    PerformanceModule,
    ReviewsModule,
    forwardRef(() => PricingModule),
    SettingsModule,
    forwardRef(() => ProductAnalyticsModule),
    forwardRef(() => SearchModule),
    forwardRef(() => CxModule),
    forwardRef(() => PimModule),
    // Slug changes on products/categories/brands must leave a 301 behind them.
    forwardRef(() => SeoModule),
  ],
  controllers: [CatalogController],
  providers: [CatalogService, CatalogRepository, CatalogCacheService, ProductViewTrackingService],
  exports: [CatalogService, CatalogRepository, CatalogCacheService],
})
export class CatalogModule {}
