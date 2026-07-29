import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { QueueService } from '../../../queue/queue.module';
import { QUEUE_NAMES } from '../../../common/constants';
import { softModuleInit } from '../../../common/utils/soft-module-init';
import { MarketingRepository } from '../marketing.repository';

@Injectable()
export class MarketingAnalyticsService implements OnModuleInit {
  private readonly logger = new Logger(MarketingAnalyticsService.name);

  constructor(
    private readonly repo: MarketingRepository,
    private readonly queue: QueueService,
  ) {}

  async onModuleInit() {
    await softModuleInit(this.logger, 'MarketingAnalyticsService', () => {
      void this.queue.addJob(QUEUE_NAMES.MARKETING, 'analytics-rollup', {}, {
        repeat: { every: 24 * 3600 * 1000 },
      });
    });
  }

  getDashboard(days = 30) {
    return this.repo.getAnalyticsDashboard(days);
  }

  getRoiReport(days = 30) {
    return this.repo.getAnalyticsDashboard(days).then(async (dashboard) => {
      const discountGiven = parseFloat(dashboard.coupons.totalDiscount);
      const orders = dashboard.conversions.find((c) => c.eventType === 'order.placed');
      const orderCount = Number(orders?.count ?? 0);
      const estimatedRevenue = orderCount * 1500;
      const roi = discountGiven > 0 ? ((estimatedRevenue - discountGiven) / discountGiven) * 100 : 0;

      return {
        period: dashboard.period,
        metrics: {
          totalEvents: dashboard.events.total,
          couponRedemptions: dashboard.coupons.usage,
          discountGiven: dashboard.coupons.totalDiscount,
          estimatedOrders: orderCount,
          estimatedRevenue: estimatedRevenue.toFixed(2),
          roi: roi.toFixed(1),
        },
        eventBreakdown: dashboard.eventBreakdown,
        conversions: dashboard.conversions,
      };
    });
  }

  async rollupDaily() {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    const dashboard = await this.repo.getAnalyticsDashboard(1);
    await this.repo.upsertAnalyticsDaily(yesterday, 'events_total', null, null, String(dashboard.events.total));
    await this.repo.upsertAnalyticsDaily(yesterday, 'coupon_usage', null, null, dashboard.coupons.totalDiscount, dashboard.coupons.usage);

    for (const row of dashboard.eventBreakdown) {
      await this.repo.upsertAnalyticsDaily(yesterday, row.eventType, 'event', null, '0', Number(row.count));
    }
  }
}
