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

  @RequirePermissions('analytics:read')
  @Get('widgets/revenue')
  widgetRevenue() {
    return this.analytics.getDashboardWidgetRevenue();
  }

  @RequirePermissions('analytics:read')
  @Get('widgets/orders')
  widgetOrders() {
    return this.analytics.getDashboardWidgetOrders();
  }

  @RequirePermissions('analytics:read')
  @Get('widgets/customers')
  widgetCustomers() {
    return this.analytics.getDashboardWidgetCustomers();
  }

  @RequirePermissions('analytics:read')
  @Get('widgets/products')
  widgetProducts() {
    return this.analytics.getDashboardWidgetProducts();
  }

  @RequirePermissions('analytics:read')
  @Get('widgets/pending-orders')
  widgetPendingOrders() {
    return this.analytics.getDashboardWidgetPendingOrders();
  }

  @RequirePermissions('analytics:read')
  @Get('widgets/low-stock')
  widgetLowStock() {
    return this.analytics.getDashboardWidgetLowStock();
  }

  @RequirePermissions('analytics:read')
  @Get('widgets/recent-orders')
  widgetRecentOrders() {
    return this.analytics.getDashboardWidgetRecentOrders();
  }
}
