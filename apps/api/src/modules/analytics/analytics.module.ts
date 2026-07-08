import { Module } from '@nestjs/common';
import { AnalyticsController } from './analytics.controller';
import { DashboardController } from './dashboard.controller';
import { ReportsController } from './reports.controller';
import { AnalyticsService } from './analytics.service';

@Module({
  controllers: [AnalyticsController, DashboardController, ReportsController],
  providers: [AnalyticsService],
})
export class AnalyticsModule {}
