import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { AiAnalyticsService } from './analytics/ai-analytics.service';
import { AiCostService } from './cost/ai-cost.service';

@ApiTags('ai-analytics')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/ai/analytics')
export class AiAnalyticsController {
  constructor(
    private readonly analytics: AiAnalyticsService,
    private readonly costService: AiCostService,
  ) {}

  @RequirePermissions('ai:analytics')
  @Get('dashboard')
  dashboard(@Query('days') days?: string) {
    return this.analytics.dashboard(days ? Number(days) : 30);
  }

  @RequirePermissions('ai:analytics')
  @Get('usage')
  usage(@Query('days') days?: string) {
    return this.analytics.usage(days ? Number(days) : 30);
  }

  @RequirePermissions('ai:cost')
  @Get('cost')
  costDashboard(@Query('days') days?: string) {
    const d = days ? Number(days) : 30;
    return Promise.all([
      this.costService.summary(d),
      this.costService.daily(d),
      this.costService.byModule(d),
      this.costService.byProvider(d),
    ]).then(([summary, daily, byModule, byProvider]) => ({
      summary,
      daily,
      byModule,
      byProvider,
    }));
  }

  @RequirePermissions('ai:analytics')
  @Get('prompts')
  promptAnalytics(@Query('days') days?: string) {
    return this.analytics.prompts(days ? Number(days) : 30);
  }

  @RequirePermissions('ai:provider')
  @Get('providers')
  providerAnalytics(@Query('days') days?: string) {
    return this.analytics.providerHealth(days ? Number(days) : 7);
  }

  @RequirePermissions('ai:logs')
  @Get('logs/:id')
  logDetail(@Param('id') id: string) {
    return this.analytics.logDetail(id);
  }
}
