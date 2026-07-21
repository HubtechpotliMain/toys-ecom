import { Module, forwardRef } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { MarketingController } from './marketing.controller';
import { MarketingRepository } from './marketing.repository';
import { MarketingService } from './marketing.service';
import { CouponEngineService } from './engines/coupon-engine.service';
import { PromotionEngineService } from './engines/promotion-engine.service';
import { DiscountCalculatorService } from './engines/discount-calculator.service';
import { AutomationEngineService } from './engines/automation-engine.service';
import { SegmentEngineService } from './engines/segment-engine.service';
import { ConversionTrackerService } from './engines/conversion-tracker.service';
import { MarketingAiEngineService } from './engines/marketing-ai-engine.service';
import { MarketingAnalyticsService } from './engines/marketing-analytics.service';
import { AbTestEngineService } from './engines/ab-test-engine.service';
import { MarketingEventBusService } from './events/marketing-event-bus.service';
import { MarketingEventPublisher } from './events/marketing-event.publisher';

@Module({
  imports: [NotificationsModule, forwardRef(() => AiModule)],
  controllers: [MarketingController],
  providers: [
    MarketingService,
    MarketingRepository,
    CouponEngineService,
    PromotionEngineService,
    DiscountCalculatorService,
    AutomationEngineService,
    SegmentEngineService,
    ConversionTrackerService,
    MarketingAiEngineService,
    MarketingAnalyticsService,
    AbTestEngineService,
    MarketingEventBusService,
    MarketingEventPublisher,
  ],
  exports: [
    MarketingService,
    CouponEngineService,
    PromotionEngineService,
    DiscountCalculatorService,
    MarketingRepository,
    MarketingEventBusService,
    MarketingEventPublisher,
    SegmentEngineService,
    ConversionTrackerService,
    MarketingAnalyticsService,
    AbTestEngineService,
  ],
})
export class MarketingModule {}
