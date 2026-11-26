import { Module, forwardRef } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { CatalogModule } from '../catalog/catalog.module';
import { WishlistModule } from '../wishlist/wishlist.module';
import { RecommendationsModule } from '../recommendations/recommendations.module';
import { LoyaltyModule } from '../loyalty/loyalty.module';
import { MarketingModule } from '../marketing/marketing.module';
import { CxController } from './cx.controller';
import { CxService } from './cx.service';
import { CxRepository } from './cx.repository';
import { CxEventBusService } from './events/cx-event-bus.service';
import { CxEventPublisher } from './events/cx-event.publisher';
import { ProfileEngineService } from './engines/profile-engine.service';
import { CxPersonalizationEngineService } from './engines/personalization-engine.service';
import { RecommendationGatewayService } from './engines/recommendation-gateway.service';
import { CompareEngineService } from './engines/compare-engine.service';
import { BrowsingHistoryEngineService } from './engines/browsing-history-engine.service';
import { HomepageEngineService } from './engines/homepage-engine.service';
import { SmartCollectionEngineService } from './engines/smart-collection-engine.service';
import { GiftFinderGatewayService } from './engines/gift-finder-gateway.service';
import { AssistantGatewayService } from './engines/assistant-gateway.service';
import { CxAnalyticsEngineService } from './engines/cx-analytics-engine.service';
import { CxJobsService } from './engines/cx-jobs.service';
import { HomeFeedController } from './feed/home-feed.controller';
import { HomeFeedService } from './feed/home-feed.service';

@Module({
  imports: [
    forwardRef(() => AiModule),
    forwardRef(() => CatalogModule),
    forwardRef(() => WishlistModule),
    forwardRef(() => RecommendationsModule),
    LoyaltyModule,
    forwardRef(() => MarketingModule),
  ],
  controllers: [CxController, HomeFeedController],
  providers: [
    CxService,
    CxRepository,
    CxEventBusService,
    CxEventPublisher,
    ProfileEngineService,
    CxPersonalizationEngineService,
    RecommendationGatewayService,
    CompareEngineService,
    BrowsingHistoryEngineService,
    HomepageEngineService,
    SmartCollectionEngineService,
    GiftFinderGatewayService,
    AssistantGatewayService,
    CxAnalyticsEngineService,
    CxJobsService,
    HomeFeedService,
  ],
  exports: [
    CxService,
    CxEventPublisher,
    CxEventBusService,
    RecommendationGatewayService,
    ProfileEngineService,
  ],
})
export class CxModule {}
