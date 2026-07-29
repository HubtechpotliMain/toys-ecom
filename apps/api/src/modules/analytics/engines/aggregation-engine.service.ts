import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { desc, eq, sql } from 'drizzle-orm';
import {
  analyticsAggregationRuns,
  createDatabase,
  dashboardSnapshots,
} from '@repo/database';
import { DRIZZLE, CACHE_TTL, QUEUE_NAMES } from '../../../common/constants';
import { softModuleInit } from '../../../common/utils/soft-module-init';
import { KpiRollupService } from './kpi-rollup.service';
import { AnalyticsCommerceQueryService } from './analytics-commerce-query.service';
import { RedisService } from '../../../redis/redis.module';
import { AnalyticsEventGatewayService } from '../events/analytics-event-gateway.service';
import { QueueService } from '../../../queue/queue.module';

/** Phase 15.6 — incremental aggregation + cache warming */
@Injectable()
export class AggregationEngineService implements OnModuleInit {
  private readonly logger = new Logger(AggregationEngineService.name);

  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly rollup: KpiRollupService,
    private readonly commerce: AnalyticsCommerceQueryService,
    private readonly redis: RedisService,
    private readonly gateway: AnalyticsEventGatewayService,
    private readonly queue: QueueService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  onModuleInit() {
    void softModuleInit(this.logger, 'AggregationEngineService', () => {
      this.gateway.registerAggregationHandler((days) => this.runIncremental(days));
      if (this.queue.enabled) {
        void this.queue.addJob(
          QUEUE_NAMES.ANALYTICS,
          'incremental-aggregate',
          { days: 7 },
          { repeat: { every: 6 * 3600 * 1000 } },
        );
      }
    });
  }

  listRuns(limit = 30) {
    return this.db
      .select()
      .from(analyticsAggregationRuns)
      .orderBy(desc(analyticsAggregationRuns.createdAt))
      .limit(limit);
  }

  async runIncremental(days = 7) {
    const started = Date.now();
    const to = new Date();
    const from = new Date(Date.now() - days * 86400000);
    await this.ensurePartitions();
    const [run] = await this.db
      .insert(analyticsAggregationRuns)
      .values({
        runType: 'incremental_kpi',
        status: 'running',
        fromDate: from.toISOString().slice(0, 10),
        toDate: to.toISOString().slice(0, 10),
      })
      .returning();

    if (!run) throw new Error('Failed to create aggregation run');

    let rowsTouched = 0;
    try {
      for (let i = 0; i < days; i++) {
        const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
        await this.rollup.runDaily(d);
        rowsTouched += 3;
      }

      const kpis = await this.commerce.executiveKpis(30);
      const snapshotDate = to.toISOString().slice(0, 10);
      const snapshotEntries: Array<[string, string | number]> = [
        ['revenue_30d', kpis.revenue],
        ['orders_30d', kpis.orders],
        ['aov_30d', kpis.averageOrderValue],
        ['conversion_rate_30d', kpis.conversionRate],
        ['inventory_value', kpis.inventoryValue],
        ['repeat_purchase_rate', kpis.repeatPurchaseRate],
      ];

      for (const [key, value] of snapshotEntries) {
        await this.db
          .insert(dashboardSnapshots)
          .values({
            snapshotDate,
            metricKey: key,
            metricValue: String(value),
          })
          .onConflictDoUpdate({
            target: [dashboardSnapshots.snapshotDate, dashboardSnapshots.metricKey],
            set: {
              metricValue: String(value),
              updatedAt: new Date(),
            },
          });
        rowsTouched += 1;
      }

      await this.invalidateDashboardCaches();
      await this.warmCaches();

      const durationMs = Date.now() - started;
      await this.db
        .update(analyticsAggregationRuns)
        .set({
          status: 'completed',
          rowsTouched,
          durationMs,
          updatedAt: new Date(),
          metadata: { warmed: true },
        })
        .where(eq(analyticsAggregationRuns.id, run.id));

      this.logger.log(`Incremental aggregation completed in ${durationMs}ms (${rowsTouched} rows)`);
      return { id: run.id, status: 'completed' as const, rowsTouched, durationMs };
    } catch (err) {
      await this.db
        .update(analyticsAggregationRuns)
        .set({
          status: 'failed',
          errorMessage: String(err),
          durationMs: Date.now() - started,
          rowsTouched,
          updatedAt: new Date(),
        })
        .where(eq(analyticsAggregationRuns.id, run.id));
      throw err;
    }
  }

  async performanceStatus() {
    const recent = await this.listRuns(5);
    const last = recent[0] ?? null;
    return {
      lastRun: last,
      recent,
      cacheKeys: [
        'analytics:admin-dashboard-stats',
        'analytics:dashboard:v2:executive:30',
        'analytics:dashboard:v2:sales:30',
      ],
      partitioning: {
        strategy: 'RANGE(occurred_at) monthly',
        ensureFn: 'analytics_ensure_event_partitions_ahead',
      },
      recommendations: [
        'Keep Redis available for dashboard cache (CACHE_TTL.SHORT/MEDIUM)',
        'Incremental aggregate every 6h covers 7 trailing days',
        'Alert evaluation hourly via BullMQ evaluate-alerts',
        'event_tracking is partitioned by month — ensurePartitions creates +3 months ahead',
      ],
    };
  }

  /** Create upcoming monthly partitions for event_tracking */
  async ensurePartitions(monthsAhead = 3) {
    try {
      await this.db.execute(sql`SELECT analytics_ensure_event_partitions_ahead(${monthsAhead})`);
    } catch (err) {
      this.logger.warn(`ensurePartitions skipped: ${String(err)}`);
    }
  }

  private async invalidateDashboardCaches() {
    const keys = [
      'analytics:admin-dashboard-stats',
      'analytics:dashboard:v2:executive:7',
      'analytics:dashboard:v2:executive:30',
      'analytics:dashboard:v2:executive:90',
      'analytics:dashboard:v2:sales:30',
      'analytics:dashboard:v2:customers:30',
      'analytics:dashboard:v2:products:30',
    ];
    await Promise.all(keys.map((k) => this.redis.del(k)));
  }

  private async warmCaches() {
    const kpis = await this.commerce.executiveKpis(30);
    await this.redis.setJson('analytics:warm:executive-kpis-30', kpis, CACHE_TTL.MEDIUM);
  }
}
