import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { AnalyticsService } from './analytics.service';

@ApiTags('reports')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/reports')
export class ReportsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @RequirePermissions('analytics:read')
  @Get('summary')
  summary(@Query('range') range?: string) {
    return this.analytics.getReportsSummary(range);
  }
}
