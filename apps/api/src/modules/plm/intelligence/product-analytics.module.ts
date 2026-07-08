import { forwardRef, Module } from '@nestjs/common';
import { ProductAnalyticsRepository } from './product-analytics.repository';
import { ProductAnalyticsService } from './product-analytics.service';
import { RecommendationsModule } from '../../recommendations/recommendations.module';

@Module({
  imports: [forwardRef(() => RecommendationsModule)],
  providers: [ProductAnalyticsRepository, ProductAnalyticsService],
  exports: [ProductAnalyticsService, ProductAnalyticsRepository],
})
export class ProductAnalyticsModule {}
