import { forwardRef, Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { PimModule } from '../pim/pim.module';
import { PerformanceModule } from '../performance/performance.module';
import { CmsModule } from '../cms/cms.module';
import { DiscoveryModule } from '../discovery/discovery.module';
import { SearchController } from './search.controller';
import { SearchRepository } from './search.repository';
import { SearchService } from './search.service';
import { SearchGatewayService } from './engines/search-gateway.service';
import { IndexManagerService } from './engines/index-manager.service';
import { SearchAnalyticsService } from './engines/search-analytics.service';
import { SearchCacheService } from './engines/search-cache.service';
import { RankingEngineService } from './engines/ranking-engine.service';
import { SynonymEngineService } from './engines/synonym-engine.service';
import { SearchSyncPublisherService } from './sync/search-sync-publisher.service';
import { SearchIndexService } from './sync/search-index.service';
import { AnalyticsModule } from '../analytics/analytics.module';
import { CxModule } from '../cx/cx.module';

@Module({
  imports: [
    PerformanceModule,
    forwardRef(() => CatalogModule),
    forwardRef(() => PimModule),
    DiscoveryModule,
    forwardRef(() => CmsModule),
    forwardRef(() => AnalyticsModule),
    forwardRef(() => CxModule),
  ],
  controllers: [SearchController],
  providers: [
    SearchService,
    SearchRepository,
    SearchGatewayService,
    IndexManagerService,
    SearchAnalyticsService,
    SearchCacheService,
    RankingEngineService,
    SynonymEngineService,
    SearchSyncPublisherService,
    SearchIndexService,
  ],
  exports: [
    SearchService,
    SearchGatewayService,
    IndexManagerService,
    SearchAnalyticsService,
    SearchSyncPublisherService,
  ],
})
export class SearchModule {}
