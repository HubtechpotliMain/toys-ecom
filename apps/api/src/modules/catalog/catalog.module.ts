import { forwardRef, Module } from '@nestjs/common';
import { CatalogController } from './catalog.controller';
import { CatalogRepository } from './catalog.repository';
import { CatalogService } from './catalog.service';
import { ReviewsModule } from '../reviews/reviews.module';
import { PricingModule } from '../pricing/pricing.module';
import { SettingsModule } from '../settings/settings.module';
import { ProductAnalyticsModule } from '../plm/intelligence/product-analytics.module';

@Module({
  imports: [ReviewsModule, PricingModule, SettingsModule, forwardRef(() => ProductAnalyticsModule)],
  controllers: [CatalogController],
  providers: [CatalogService, CatalogRepository],
  exports: [CatalogService, CatalogRepository],
})
export class CatalogModule {}
