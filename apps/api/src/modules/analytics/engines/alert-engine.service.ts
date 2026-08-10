import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import {
  analyticsAlertEvents,
  analyticsAlertRules,
  createDatabase,
  eventTracking,
} from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import { softModuleInit } from '../../../common/utils/soft-module-init';
import { AnalyticsCommerceQueryService } from './analytics-commerce-query.service';
import { AiAnalyticsService } from '../../ai/analytics/ai-analytics.service';
import { AnalyticsEventGatewayService } from '../events/analytics-event-gateway.service';
import { QueueService } from '../../../queue/queue.module';
import { QUEUE_NAMES } from '../../../common/constants';
import { compareAlertThreshold } from '../analytics.constants';
import { AlertNotifyService } from './alert-notify.service';

function compare(op: string, value: number, threshold: number) {
  return compareAlertThreshold(op, value, threshold);
}

/** Phase 15.6 — config-driven business alert evaluation */
@Injectable()
export class AlertEngineService implements OnModuleInit {
  private readonly logger = new Logger(AlertEngineService.name);

  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly commerce: AnalyticsCommerceQueryService,
    private readonly aiAnalytics: AiAnalyticsService,
    private readonly gateway: AnalyticsEventGatewayService,
    private readonly queue: QueueService,
    private readonly notify: AlertNotifyService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  onModuleInit() {
    void softModuleInit(this.logger, 'AlertEngineService', () => {
      this.gateway.registerAlertHandler(() => this.evaluateAll());
      if (this.queue.enabled) {
        void this.queue.addJob(
          QUEUE_NAMES.ANALYTICS,
          'evaluate-alerts',
          {},
          { repeat: { every: 60 * 60 * 1000 } },
        );
      }
    });
  }

  async listRules(activeOnly = false) {
    try {
      return await this.db
        .select()
        .from(analyticsAlertRules)
        .where(activeOnly ? eq(analyticsAlertRules.isActive, true) : undefined)
        .orderBy(analyticsAlertRules.name);
    } catch (err) {
      this.logger.warn(`listRules skipped: ${err instanceof Error ? err.message : String(err)}`);
      return [];
    }
  }

  async updateRule(
    id: string,
    data: Partial<{
      threshold: string;
      operator: string;
      severity: string;
      isActive: boolean;
      cooldownMinutes: number;
      windowHours: number;
      name: string;
      description: string;
    }>,
  ) {
    const [row] = await this.db
      .update(analyticsAlertRules)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(analyticsAlertRules.id, id))
      .returning();
    if (!row) throw new NotFoundException('Alert rule not found');
    return row;
  }

  async listEvents(opts?: { status?: string; limit?: number }) {
    const limit = Math.min(opts?.limit ?? 50, 200);
    try {
      return await this.db
        .select()
        .from(analyticsAlertEvents)
        .where(opts?.status ? eq(analyticsAlertEvents.status, opts.status) : undefined)
        .orderBy(desc(analyticsAlertEvents.createdAt))
        .limit(limit);
    } catch (err) {
      this.logger.warn(`listEvents skipped: ${err instanceof Error ? err.message : String(err)}`);
      return [];
    }
  }

  async acknowledge(id: string, adminUserId: string) {
    const [row] = await this.db
      .update(analyticsAlertEvents)
      .set({
        status: 'acknowledged',
        acknowledgedBy: adminUserId,
        acknowledgedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(analyticsAlertEvents.id, id))
      .returning();
    if (!row) throw new NotFoundException('Alert event not found');
    return row;
  }

  async resolve(id: string) {
    const [row] = await this.db
      .update(analyticsAlertEvents)
      .set({
        status: 'resolved',
        resolvedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(analyticsAlertEvents.id, id))
      .returning();
    if (!row) throw new NotFoundException('Alert event not found');
    return row;
  }

  async evaluateAll() {
    const rules = await this.listRules(true);
    const metrics = await this.collectMetrics();
    const fired: Array<{ slug: string; id: string }> = [];

    for (const rule of rules) {
      const value = metrics[rule.metricKey];
      if (value == null || Number.isNaN(value)) continue;
      const threshold = Number(rule.threshold);
      if (!compare(rule.operator, value, threshold)) continue;

      if (await this.inCooldown(rule.id, rule.cooldownMinutes)) continue;

      const [event] = await this.db
        .insert(analyticsAlertEvents)
        .values({
          ruleId: rule.id,
          alertType: rule.alertType,
          severity: rule.severity,
          title: rule.name,
          message: `${rule.name}: ${rule.metricKey}=${value} (${rule.operator} ${threshold})`,
          metricKey: rule.metricKey,
          metricValue: String(value),
          threshold: String(threshold),
          status: 'open',
          metadata: { windowHours: rule.windowHours },
        })
        .returning();

      if (event) {
        fired.push({ slug: rule.slug, id: event.id });
        this.gateway.emit({
          eventName: 'custom.analytics_alert',
          sourceModule: 'system',
          properties: {
            alertType: rule.alertType,
            severity: rule.severity,
            metricKey: rule.metricKey,
            metricValue: value,
            eventId: event.id,
          },
        });
        void this.notify
          .notifyAlert({
            title: rule.name,
            message: event.message,
            severity: rule.severity,
            alertType: rule.alertType,
            eventId: event.id,
          })
          .catch((err) => this.logger.warn(`Alert notify failed: ${String(err)}`));
      }
    }

    this.logger.log(`Alert evaluation complete — fired ${fired.length}`);
    return { evaluated: rules.length, fired, metrics };
  }

  private async collectMetrics(): Promise<Record<string, number>> {
    const [kpis24, kpis48, risk, zeroResults, aiCost] = await Promise.all([
      this.commerce.executiveKpis(1),
      this.commerce.executiveKpis(2),
      this.commerce.inventoryRiskSku(500),
      this.zeroResultCount(24),
      this.aiCost7d(),
    ]);

    const ordersCurrent = kpis24.orders;
    const ordersPrior = Math.max(0, kpis48.orders - kpis24.orders);
    const orderGrowthPct =
      ordersPrior > 0 ? ((ordersCurrent - ordersPrior) / ordersPrior) * 100 : ordersCurrent > 0 ? 100 : 0;

    return {
      revenue: Number(kpis24.revenue),
      orders: ordersCurrent,
      order_growth_pct: Number(orderGrowthPct.toFixed(2)),
      return_rate: Number(kpis24.returnRate),
      refund_rate: Number(kpis24.refundRate),
      low_stock_skus: risk.length,
      zero_result_searches: zeroResults,
      ai_cost_7d: aiCost,
      conversion_rate: Number(kpis24.conversionRate),
    };
  }

  private async zeroResultCount(hours: number) {
    const from = new Date(Date.now() - hours * 3600000);
    const rows = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(eventTracking)
      .where(
        and(
          eq(eventTracking.eventName, 'search.performed'),
          gte(eventTracking.occurredAt, from),
          sql`coalesce((${eventTracking.metadata}->>'resultCount')::int, 1) = 0`,
        ),
      );
    return Number(rows[0]?.total ?? 0);
  }

  private async aiCost7d() {
    try {
      const summary = (await this.aiAnalytics.costSummary(7)) as { totalCost?: string | number };
      return Number(summary?.totalCost ?? 0);
    } catch {
      return 0;
    }
  }

  private async inCooldown(ruleId: string, cooldownMinutes: number) {
    const since = new Date(Date.now() - cooldownMinutes * 60000);
    const [row] = await this.db
      .select({ id: analyticsAlertEvents.id })
      .from(analyticsAlertEvents)
      .where(
        and(
          eq(analyticsAlertEvents.ruleId, ruleId),
          gte(analyticsAlertEvents.createdAt, since),
        ),
      )
      .limit(1);
    return !!row;
  }
}
