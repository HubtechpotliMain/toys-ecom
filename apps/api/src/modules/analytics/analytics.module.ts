import { Module, forwardRef } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { AnalyticsController } from './analytics.controller';
import { DashboardController } from './dashboard.controller';
import { ReportsController } from './reports.controller';
import { AnalyticsService } from './analytics.service';
import { AnalyticsRepository } from './analytics.repository';
import { AnalyticsEventGatewayService } from './events/analytics-event-gateway.service';
import { AnalyticsEventPublisher } from './events/analytics-event.publisher';
import { EventProcessorService } from './engines/event-processor.service';
import { KpiRollupService } from './engines/kpi-rollup.service';
import { MetricRegistryService } from './engines/metric-registry.service';
import { DashboardEngineService } from './engines/dashboard-engine.service';
import { AnalyticsCommerceQueryService } from './engines/analytics-commerce-query.service';
import { ReportEngineService } from './engines/report-engine.service';
import { ForecastEngineService } from './engines/forecast-engine.service';
import { AiInsightsEngineService } from './engines/ai-insights-engine.service';
import { AlertEngineService } from './engines/alert-engine.service';
import { AlertNotifyService } from './engines/alert-notify.service';
import { AggregationEngineService } from './engines/aggregation-engine.service';

@Module({
  // forwardRef: Analytics → Ai → Search → Analytics
  imports: [forwardRef(() => AiModule)],
  controllers: [AnalyticsController, DashboardController, ReportsController],
  providers: [
    AnalyticsService,
    AnalyticsRepository,
    AnalyticsEventGatewayService,
    AnalyticsEventPublisher,
    EventProcessorService,
    KpiRollupService,
    MetricRegistryService,
    DashboardEngineService,
    AnalyticsCommerceQueryService,
    ReportEngineService,
    ForecastEngineService,
    AiInsightsEngineService,
    AlertEngineService,
    AlertNotifyService,
    AggregationEngineService,
  ],
  exports: [
    AnalyticsEventPublisher,
    AnalyticsService,
    DashboardEngineService,
    ReportEngineService,
    ForecastEngineService,
    AiInsightsEngineService,
    AlertEngineService,
  ],
})
export class AnalyticsModule {}
