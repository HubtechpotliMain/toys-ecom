import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { AnalyticsService } from './analytics.service';

@ApiTags('dashboard')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/dashboard')
export class DashboardController {
  constructor(private readonly analytics: AnalyticsService) {}

  @RequirePermissions('analytics:read')
  @Get('stats')
  stats() {
    return this.analytics.getDashboardStats();
  }
}
