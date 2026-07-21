import { Injectable } from '@nestjs/common';
import { CxRepository } from '../cx.repository';

@Injectable()
export class CxAnalyticsEngineService {
  constructor(private readonly repo: CxRepository) {}

  rollupDaily() {
    return this.repo.rollupRecommendationDaily(2);
  }

  async getDashboard(days = 30) {
    const overview = await this.repo.overviewStats(days);
    const byBlock = await this.repo.recommendationStats(days);

    const totals = byBlock.reduce(
      (acc, row) => {
        acc.impressions += row.impressions;
        acc.clicks += row.clicks;
        acc.conversions += row.conversions;
        acc.revenue += Number(row.revenue ?? 0);
        return acc;
      },
      { impressions: 0, clicks: 0, conversions: 0, revenue: 0 },
    );

    const ctr =
      totals.impressions > 0
        ? Number(((totals.clicks / totals.impressions) * 100).toFixed(2))
        : overview.ctr;

    return {
      overview: {
        ...overview,
        ctr,
        recommendationRevenue: totals.revenue,
        conversions: totals.conversions,
      },
      byBlock,
      personalizationScore: {
        avgHint: 'Derived from cx_customer_profiles.personalization_score',
      },
      metrics: {
        ctr,
        recommendationRevenue: totals.revenue,
        wishlistGrowth: overview.wishlistItems,
        giftFinderUsage: overview.giftFinderSessions,
      },
    };
  }

  listEvents(limit = 50, eventType?: string) {
    return this.repo.listRecentEvents(limit, eventType);
  }
}
