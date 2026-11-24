import { forwardRef, Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { PerformanceModule } from '../performance/performance.module';
import { ReviewsModule } from '../reviews/reviews.module';
import { SearchModule } from '../search/search.module';
import { SeoModule } from '../seo/seo.module';
import { AiModule } from '../ai/ai.module';
import { MarketingModule } from '../marketing/marketing.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { SettingsModule } from '../settings/settings.module';
import { CmsController } from './cms.controller';
import { CmsRepository } from './cms.repository';
import { CmsService } from './cms.service';
import { BannerSlotsRepository } from './banner-slots.repository';
import { BannerSlotsService } from './banner-slots.service';
import { ContentSectionsRepository } from './content-sections.repository';
import { ContentSectionsService } from './content-sections.service';
import { ComponentRegistryService } from './engines/component-registry.service';
import { PageEngineService } from './engines/page-engine.service';
import { PublishingEngineService } from './engines/publishing-engine.service';
import { VersionManagerService } from './engines/version-manager.service';
import { TemplateEngineService } from './engines/template-engine.service';
import { PersonalizationEngineService } from './engines/personalization-engine.service';
import { CmsAiEngineService } from './engines/cms-ai-engine.service';
import { LocalizationEngineService } from './engines/localization-engine.service';
import { PreviewTokenService } from './engines/preview-token.service';
import { CmsAnalyticsService } from './engines/cms-analytics.service';
import { CmsCacheInvalidationService } from './engines/cms-cache-invalidation.service';
import { MediaVariantsLookupService } from './media-variants-lookup.service';

@Module({
  imports: [
    PerformanceModule,
    SettingsModule,
    forwardRef(() => CatalogModule),
    ReviewsModule,
    forwardRef(() => SearchModule),
    SeoModule,
    forwardRef(() => AiModule),
    forwardRef(() => MarketingModule),
    forwardRef(() => AnalyticsModule),
  ],
  controllers: [CmsController],
  providers: [
    CmsService,
    CmsRepository,
    BannerSlotsRepository,
    BannerSlotsService,
    ContentSectionsRepository,
    ContentSectionsService,
    ComponentRegistryService,
    PageEngineService,
    PublishingEngineService,
    VersionManagerService,
    TemplateEngineService,
    PersonalizationEngineService,
    CmsAiEngineService,
    LocalizationEngineService,
    PreviewTokenService,
    CmsAnalyticsService,
    CmsCacheInvalidationService,
    MediaVariantsLookupService,
  ],
  exports: [
    CmsRepository,
    CmsService,
    BannerSlotsService,
    ContentSectionsService,
    PageEngineService,
    ComponentRegistryService,
    TemplateEngineService,
    LocalizationEngineService,
  ],
})
export class CmsModule {}
