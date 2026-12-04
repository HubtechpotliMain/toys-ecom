import { Module, forwardRef } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { PimModule } from '../pim/pim.module';
import { SearchModule } from '../search/search.module';
import { SupportModule } from '../support/support.module';
import { AiController } from './ai.controller';
import { AiPlatformController } from './ai-platform.controller';
import { AiServicesController } from './ai-services.controller';
import { CustomerAiController } from './customer-ai.controller';
import { AiAnalyticsController } from './ai-analytics.controller';
import { AiService } from './ai.service';
import { AiRepository } from './ai.repository';
import { AiPlatformRepository } from './ai-platform.repository';
import { AiGatewayService } from './gateway/ai-gateway.service';
import { ProviderManagerService } from './providers/provider-manager.service';
import { OpenAiProviderAdapter } from './providers/openai.adapter';
import { GeminiProviderAdapter } from './providers/gemini.adapter';
import { StubProviderAdapter } from './providers/stub.adapter';
import { PromptService } from './prompts/prompt.service';
import { AiJobService } from './jobs/ai-job.service';
import { AiCacheService } from './cache/ai-cache.service';
import { AiCostService } from './cost/ai-cost.service';
import { AiContentService } from './services/ai-content.service';
import { ProductAiService } from './services/product-ai.service';
import { ProductCompleteService } from './services/product-complete.service';
import { SeoCatalogService } from './services/seo-catalog.service';
import { SeoAiService } from './services/seo-ai.service';
import { MarketingAiService } from './services/marketing-ai.service';
import { TranslationAiService } from './services/translation-ai.service';
import { ImageAiService } from './services/image-ai.service';
import { CustomerAiRepository } from './customer/customer-ai.repository';
import { GiftFinderService } from './customer/gift-finder.service';
import { AiSearchService } from './customer/ai-search.service';
import { ShoppingAssistantService } from './customer/shopping-assistant.service';
import { SupportAssistantService } from './customer/support-assistant.service';
import { AiAnalyticsService } from './analytics/ai-analytics.service';
import { ClaudeClientService } from './claude/claude-client.service';
import { ClaudeRepository } from './claude/claude.repository';
import { ClaudeContentService } from './claude/claude-content.service';
import { ClaudeReviewService } from './claude/claude-review.service';
import { ClaudeContentController } from './claude/claude-content.controller';
import { ClaudeGatewayRoute } from './claude/claude-gateway-route';
import { ClaudeAltTextService } from './claude/claude-alt-text.service';
import { ClaudeAltTextReviewService } from './claude/claude-alt-text-review.service';
import { ClaudeAltTextController } from './claude/claude-alt-text.controller';
import { ClaudeAutomationService } from './claude/claude-automation.service';
import { AltGalleryRepository } from './claude/alt-gallery/alt-gallery.repository';
import { AltGalleryService } from './claude/alt-gallery/alt-gallery.service';
import { AltApplyService } from './claude/alt-gallery/alt-apply.service';
import { AltBulkRunner } from './claude/alt-gallery/alt-bulk.runner';
import { AltBulkService } from './claude/alt-gallery/alt-bulk.service';
import { AltGalleryReviewService } from './claude/alt-gallery/alt-gallery-review.service';
import { AltGalleryController } from './claude/alt-gallery/alt-gallery.controller';
import { ProviderSelectionService } from './provider-selection/provider-selection.service';
import { ProviderSelectionController } from './provider-selection/provider-selection.controller';
import { ProviderHealthService } from './structured/provider-health.service';
import { ClaudeStructuredClient } from './structured/claude-structured.client';
import { OpenAiStructuredClient } from './structured/openai-structured.client';
import { StructuredAiService } from './structured/structured-ai.service';
import { AiSyncBatchRunner } from './structured/ai-sync-batch.runner';
import { AiSyncBatchService } from './structured/ai-sync-batch.service';
import { GatewayProviderRouting } from './gateway/gateway-provider-routing';

@Module({
  imports: [
    forwardRef(() => CatalogModule),
    forwardRef(() => PimModule),
    forwardRef(() => SearchModule),
    SupportModule,
  ],
  controllers: [
    AiController,
    AiPlatformController,
    AiServicesController,
    CustomerAiController,
    AiAnalyticsController,
    ClaudeContentController,
    ClaudeAltTextController,
    AltGalleryController,
    ProviderSelectionController,
  ],
  providers: [
    AiService,
    AiRepository,
    AiPlatformRepository,
    AiGatewayService,
    ProviderManagerService,
    OpenAiProviderAdapter,
    GeminiProviderAdapter,
    StubProviderAdapter,
    PromptService,
    AiJobService,
    AiCacheService,
    AiCostService,
    AiContentService,
    ProductAiService,
    ProductCompleteService,
    SeoCatalogService,
    SeoAiService,
    MarketingAiService,
    TranslationAiService,
    ImageAiService,
    CustomerAiRepository,
    GiftFinderService,
    AiSearchService,
    ShoppingAssistantService,
    SupportAssistantService,
    AiAnalyticsService,
    ClaudeClientService,
    ClaudeRepository,
    ClaudeContentService,
    ClaudeReviewService,
    ClaudeGatewayRoute,
    ClaudeAltTextService,
    ClaudeAltTextReviewService,
    ClaudeAutomationService,
    AltGalleryRepository,
    AltGalleryService,
    AltApplyService,
    AltBulkRunner,
    AltBulkService,
    AltGalleryReviewService,
    ProviderSelectionService,
    ProviderHealthService,
    ClaudeStructuredClient,
    OpenAiStructuredClient,
    StructuredAiService,
    GatewayProviderRouting,
    AiSyncBatchRunner,
    AiSyncBatchService,
  ],
  exports: [
    ProviderSelectionService,
    AltGalleryService,
    AltApplyService,
    ClaudeAutomationService,
    AiGatewayService,
    ProviderManagerService,
    AiService,
    PromptService,
    AiJobService,
    ImageAiService,
    ShoppingAssistantService,
    GiftFinderService,
    AiAnalyticsService,
    MarketingAiService,
    SeoAiService,
    TranslationAiService,
  ],
})
export class AiModule {}
