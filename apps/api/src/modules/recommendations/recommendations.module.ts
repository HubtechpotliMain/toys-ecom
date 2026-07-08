import { forwardRef, Module } from '@nestjs/common';
import { RecommendationsController } from './recommendations.controller';
import { RecommendationsRepository } from './recommendations.repository';
import { RecommendationsService } from './recommendations.service';
import { CatalogModule } from '../catalog/catalog.module';

@Module({
  imports: [forwardRef(() => CatalogModule)],
  controllers: [RecommendationsController],
  providers: [RecommendationsService, RecommendationsRepository],
  exports: [RecommendationsService, RecommendationsRepository],
})
export class RecommendationsModule {}
