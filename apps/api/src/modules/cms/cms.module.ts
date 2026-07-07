import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { ReviewsModule } from '../reviews/reviews.module';
import { CmsController } from './cms.controller';
import { CmsRepository } from './cms.repository';
import { CmsService } from './cms.service';

@Module({
  imports: [CatalogModule, ReviewsModule],
  controllers: [CmsController],
  providers: [CmsService, CmsRepository],
})
export class CmsModule {}
