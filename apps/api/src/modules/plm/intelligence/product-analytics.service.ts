import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type { LeaderboardType, ProductAnalyticsDashboard, ProductAnalyticsFilter } from '@repo/types';
import { productAnalyticsFilterSchema } from '@repo/types';
import { ProductAnalyticsRepository } from './product-analytics.repository';
import { RecommendationsRepository } from '../../recommendations/recommendations.repository';
import { RedisService } from '../../../redis/redis.module';
import { QueueService } from '../../../queue/queue.module';
import { CACHE_TTL, QUEUE_NAMES } from '../../../common/constants';
import { softModuleInit } from '../../../common/utils/soft-module-init';

@Injectable()
export class ProductAnalyticsService implements OnModuleInit {
  private readonly logger = new Logger(ProductAnalyticsService.name);

  constructor(
    private readonly repo: ProductAnalyticsRepository,
    private readonly recommendationsRepo: RecommendationsRepository,
    private readonly redis: RedisService,
    private readonly queue: QueueService,
  ) {}

  async onModuleInit() {
    await softModuleInit(this.logger, 'ProductAnalyticsService', () => {
      this.queue.registerWorker(QUEUE_NAMES.ANALYTICS_ROLLUP, async (job) => {
        if (job.name === 'rollup' || !job.name) {
          await this.runRollup();
        }
      });
      if (this.queue.enabled) {
        void this.queue.addJob(QUEUE_NAMES.ANALYTICS_ROLLUP, 'rollup', {}, { repeat: { every: 24 * 3600 * 1000 } });
      } else {
        setInterval(() => void this.runRollup(), 24 * 3600 * 1000);
      }
    });
  }

  async runRollup() {
    try {
      await this.recommendationsRepo.refreshSalesDaily();
      await this.repo.refreshProductScores();
      this.logger.log('Analytics rollup completed');
    } catch (err) {
      this.logger.warn(`Analytics rollup failed: ${String(err)}`);
    }
  }

  recordView(productId: string) {
    void this.repo.recordView(productId).catch((err) => {
      this.logger.warn(`recordView failed: ${err instanceof Error ? err.message : String(err)}`);
    });
    void this.recommendationsRepo.bumpDailyView(productId).catch((err) => {
      this.logger.warn(`bumpDailyView failed: ${err instanceof Error ? err.message : String(err)}`);
    });
  }

  async recordAddToCart(variantId: string) {
    const [row] = await this.repo.resolveProductIdFromVariant(variantId);
    if (row) void this.repo.recordAddToCart(row.productId);
  }

  async recordPurchaseForOrder(orderId: string) {
    const rows = await this.repo.getOrderProductPurchases(orderId);
    for (const row of rows) {
      const qty = Number(row.qty);
      const unitRevenue = qty > 0 ? Number(row.revenue) / qty : 0;
      for (let i = 0; i < qty; i++) {
        void this.repo.recordPurchase(row.product_id, unitRevenue);
      }
    }
  }

  async recordWishlist(variantId: string) {
    const [row] = await this.repo.resolveProductIdFromVariant(variantId);
    if (row) void this.repo.recordWishlist(row.productId);
  }

  recordReturn(productId: string) {
    void this.repo.recordReturn(productId);
  }

  recordRefund(productId: string) {
    void this.repo.recordRefund(productId);
  }

  private cacheKey(prefix: string, filters: ProductAnalyticsFilter) {
    return `plm:analytics:${prefix}:${JSON.stringify(filters)}`;
  }

  async getDashboard(raw: Record<string, unknown>): Promise<ProductAnalyticsDashboard> {
    const filters = productAnalyticsFilterSchema.parse(raw);
    const cacheKey = this.cacheKey('dashboard', filters);
    const cached = await this.redis.getJson<ProductAnalyticsDashboard>(cacheKey);
    if (cached) return cached;

    const [kpis, revenueTrend, viewsTrend, ordersTrend, conversionTrend, inventoryTrend] = await Promise.all([
      this.repo.getKpis(filters),
      this.repo.getTrend('revenue', filters),
      this.repo.getTrend('views', filters),
      this.repo.getTrend('purchases', filters),
      this.repo.getTrend('purchases', filters).then(async (orders) => {
        const views = await this.repo.getTrend('views', filters);
        const viewMap = new Map(views.map((v) => [v.date, v.value]));
        return orders.map((o) => ({
          date: o.date,
          value: viewMap.get(o.date) ? o.value / (viewMap.get(o.date) ?? 1) : 0,
        }));
      }),
      this.repo.getInventoryTrend(filters),
    ]);

    const result: ProductAnalyticsDashboard = {
      kpis,
      revenueTrend,
      viewsTrend,
      ordersTrend,
      conversionTrend,
      inventoryTrend,
    };
    await this.redis.setJson(cacheKey, result, CACHE_TTL.MEDIUM);
    return result;
  }

  async getLeaderboard(type: LeaderboardType, raw: Record<string, unknown>) {
    const filters = productAnalyticsFilterSchema.parse(raw);
    const items = await this.repo.getLeaderboard(type, filters, filters.limit);
    return { type, items, nextCursor: null };
  }

  async getProductAnalytics(productId: string, raw: Record<string, unknown>) {
    const filters = productAnalyticsFilterSchema.parse(raw);
    return this.repo.getProductMetrics(productId, filters);
  }
}
