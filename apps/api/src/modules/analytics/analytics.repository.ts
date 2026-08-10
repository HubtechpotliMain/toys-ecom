import { Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm';
import {
  analyticsDashboardDefinitions,
  analyticsEventIdempotency,
  analyticsKpiDaily,
  analyticsMetricDefinitions,
  conversionFunnels,
  createDatabase,
  eventTracking,
  productAnalyticsDaily,
  searchAnalyticsDaily,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class AnalyticsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() {
    return this.drizzle.db;
  }

  async findByIdempotencyKey(key: string) {
    const [map] = await this.db
      .select()
      .from(analyticsEventIdempotency)
      .where(eq(analyticsEventIdempotency.idempotencyKey, key))
      .limit(1);
    if (!map) return null;
    const [row] = await this.db
      .select({ id: eventTracking.id, eventName: eventTracking.eventName })
      .from(eventTracking)
      .where(eq(eventTracking.id, map.eventId))
      .limit(1);
    return row ?? { id: map.eventId, eventName: 'unknown' };
  }

  async insertEvent(data: {
    eventName: string;
    userId?: string | null;
    sessionId?: string | null;
    anonymousId?: string | null;
    brandId?: string | null;
    sourceModule: string;
    idempotencyKey?: string | null;
    eventVersion?: number;
    metadata?: Record<string, unknown>;
    occurredAt?: Date;
  }) {
    const [row] = await this.db
      .insert(eventTracking)
      .values({
        eventName: data.eventName,
        userId: data.userId ?? null,
        sessionId: data.sessionId ?? null,
        anonymousId: data.anonymousId ?? null,
        brandId: data.brandId ?? null,
        sourceModule: data.sourceModule,
        idempotencyKey: data.idempotencyKey ?? null,
        eventVersion: data.eventVersion ?? 1,
        metadata: data.metadata ?? {},
        occurredAt: data.occurredAt ?? new Date(),
      })
      .returning({
        id: eventTracking.id,
        eventName: eventTracking.eventName,
      });

    if (row && data.idempotencyKey) {
      await this.db
        .insert(analyticsEventIdempotency)
        .values({
          idempotencyKey: data.idempotencyKey,
          eventId: row.id,
        })
        .onConflictDoNothing();
    }

    return row ? [row] : [];
  }

  async findEventById(id: string) {
    const [row] = await this.db.select().from(eventTracking).where(eq(eventTracking.id, id)).limit(1);
    return row ?? null;
  }

  async markEventProcessed(id: string) {
    await this.db
      .update(eventTracking)
      .set({ processedAt: new Date() })
      .where(eq(eventTracking.id, id));
  }

  async listEvents(opts: {
    limit?: number;
    eventName?: string;
    sourceModule?: string;
  }) {
    const limit = Math.min(opts.limit ?? 50, 200);
    const conditions = [];
    if (opts.eventName) conditions.push(eq(eventTracking.eventName, opts.eventName));
    if (opts.sourceModule) conditions.push(eq(eventTracking.sourceModule, opts.sourceModule));

    return this.db
      .select({
        id: eventTracking.id,
        eventName: eventTracking.eventName,
        userId: eventTracking.userId,
        sessionId: eventTracking.sessionId,
        sourceModule: eventTracking.sourceModule,
        brandId: eventTracking.brandId,
        processedAt: eventTracking.processedAt,
        occurredAt: eventTracking.occurredAt,
        metadata: eventTracking.metadata,
      })
      .from(eventTracking)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(eventTracking.occurredAt))
      .limit(limit);
  }

  async overviewStats(days = 7) {
    const from = new Date(Date.now() - days * 86400000);
    const [[totals], [unprocessed], topEvents, bySource] = await Promise.all([
      this.db
        .select({ total: count() })
        .from(eventTracking)
        .where(gte(eventTracking.occurredAt, from)),
      this.db
        .select({ total: count() })
        .from(eventTracking)
        .where(and(gte(eventTracking.occurredAt, from), isNull(eventTracking.processedAt))),
      this.db
        .select({
          eventName: eventTracking.eventName,
          count: count(),
        })
        .from(eventTracking)
        .where(gte(eventTracking.occurredAt, from))
        .groupBy(eventTracking.eventName)
        .orderBy(desc(count()))
        .limit(10),
      this.db
        .select({
          sourceModule: eventTracking.sourceModule,
          count: count(),
        })
        .from(eventTracking)
        .where(gte(eventTracking.occurredAt, from))
        .groupBy(eventTracking.sourceModule)
        .orderBy(desc(count())),
    ]);

    return {
      days,
      eventsLastPeriod: Number(totals?.total ?? 0),
      unprocessed: Number(unprocessed?.total ?? 0),
      topEvents: topEvents.map((e) => ({ eventName: e.eventName, count: Number(e.count) })),
      bySource: bySource.map((s) => ({
        sourceModule: s.sourceModule,
        count: Number(s.count),
      })),
    };
  }

  async listMetricDefinitions(activeOnly = true) {
    try {
      return await this.db
        .select()
        .from(analyticsMetricDefinitions)
        .where(activeOnly ? eq(analyticsMetricDefinitions.isActive, true) : undefined)
        .orderBy(analyticsMetricDefinitions.category, analyticsMetricDefinitions.key);
    } catch {
      return [];
    }
  }

  async listDashboardDefinitions(activeOnly = true) {
    try {
      return await this.db
        .select()
        .from(analyticsDashboardDefinitions)
        .where(activeOnly ? eq(analyticsDashboardDefinitions.isActive, true) : undefined)
        .orderBy(analyticsDashboardDefinitions.dashboardType, analyticsDashboardDefinitions.slug);
    } catch {
      return [];
    }
  }

  async getDashboardBySlug(slug: string) {
    try {
      const [row] = await this.db
        .select()
        .from(analyticsDashboardDefinitions)
        .where(and(eq(analyticsDashboardDefinitions.slug, slug), eq(analyticsDashboardDefinitions.isActive, true)))
        .limit(1);
      return row ?? null;
    } catch {
      return null;
    }
  }

  async listKpis(opts: { from: string; to: string; keys?: string[] }) {
    const conditions = [
      gte(analyticsKpiDaily.date, opts.from),
      lte(analyticsKpiDaily.date, opts.to),
    ];
    if (opts.keys?.length) {
      conditions.push(inArray(analyticsKpiDaily.metricKey, opts.keys));
    }
    return this.db
      .select()
      .from(analyticsKpiDaily)
      .where(and(...conditions))
      .orderBy(analyticsKpiDaily.date, analyticsKpiDaily.metricKey);
  }

  async incrementFunnelStep(date: string, funnelName: string, stepName: string, delta = 1) {
    await this.db
      .insert(conversionFunnels)
      .values({
        date,
        funnelName,
        stepName,
        count: delta,
      })
      .onConflictDoUpdate({
        target: [conversionFunnels.date, conversionFunnels.funnelName, conversionFunnels.stepName],
        set: {
          count: sql`${conversionFunnels.count} + ${delta}`,
          updatedAt: new Date(),
        },
      });
  }

  async incrementProductDaily(
    productId: string,
    date: string,
    field: 'views' | 'addToCarts' | 'wishlistAdds' | 'purchases' | 'returns' | 'refunds',
    delta = 1,
  ) {
    const columnMap = {
      views: productAnalyticsDaily.views,
      addToCarts: productAnalyticsDaily.addToCarts,
      wishlistAdds: productAnalyticsDaily.wishlistAdds,
      purchases: productAnalyticsDaily.purchases,
      returns: productAnalyticsDaily.returns,
      refunds: productAnalyticsDaily.refunds,
    } as const;

    await this.db
      .insert(productAnalyticsDaily)
      .values({
        productId,
        date,
        views: field === 'views' ? delta : 0,
        addToCarts: field === 'addToCarts' ? delta : 0,
        wishlistAdds: field === 'wishlistAdds' ? delta : 0,
        purchases: field === 'purchases' ? delta : 0,
        returns: field === 'returns' ? delta : 0,
        refunds: field === 'refunds' ? delta : 0,
      })
      .onConflictDoUpdate({
        target: [productAnalyticsDaily.productId, productAnalyticsDaily.date],
        set: {
          [field]: sql`${columnMap[field]} + ${delta}`,
          updatedAt: new Date(),
        },
      });
  }

  async upsertSearchDaily(date: string, query: string, opts: { searches?: number; clicks?: number; zero?: number }) {
    await this.db
      .insert(searchAnalyticsDaily)
      .values({
        date,
        query: query.slice(0, 255),
        searchCount: opts.searches ?? 0,
        clickCount: opts.clicks ?? 0,
        zeroResultCount: opts.zero ?? 0,
      })
      .onConflictDoUpdate({
        target: [searchAnalyticsDaily.date, searchAnalyticsDaily.query],
        set: {
          searchCount: sql`${searchAnalyticsDaily.searchCount} + ${opts.searches ?? 0}`,
          clickCount: sql`${searchAnalyticsDaily.clickCount} + ${opts.clicks ?? 0}`,
          zeroResultCount: sql`${searchAnalyticsDaily.zeroResultCount} + ${opts.zero ?? 0}`,
          updatedAt: new Date(),
        },
      });
  }

  private brandDimension(brandId?: string | null) {
    if (brandId) return { dimensionKey: 'brand', dimensionValue: brandId, brandId };
    return { dimensionKey: '_', dimensionValue: '_', brandId: null as string | null };
  }

  async upsertKpiDaily(data: {
    date: string;
    metricKey: string;
    brandId?: string | null;
    dimensionKey?: string;
    dimensionValue?: string;
    value: string | number;
  }) {
    const dim =
      data.dimensionKey && data.dimensionValue
        ? {
            dimensionKey: data.dimensionKey,
            dimensionValue: data.dimensionValue,
            brandId: data.brandId ?? null,
          }
        : this.brandDimension(data.brandId);

    await this.db
      .insert(analyticsKpiDaily)
      .values({
        date: data.date,
        metricKey: data.metricKey,
        brandId: dim.brandId,
        dimensionKey: dim.dimensionKey,
        dimensionValue: dim.dimensionValue,
        value: String(data.value),
      })
      .onConflictDoUpdate({
        target: [
          analyticsKpiDaily.date,
          analyticsKpiDaily.metricKey,
          analyticsKpiDaily.dimensionKey,
          analyticsKpiDaily.dimensionValue,
        ],
        set: {
          value: String(data.value),
          brandId: dim.brandId,
          updatedAt: new Date(),
        },
      });
  }

  async incrementKpiDaily(data: {
    date: string;
    metricKey: string;
    brandId?: string | null;
    delta?: number;
  }) {
    const delta = data.delta ?? 1;
    const dim = this.brandDimension(data.brandId);
    await this.db
      .insert(analyticsKpiDaily)
      .values({
        date: data.date,
        metricKey: data.metricKey,
        brandId: dim.brandId,
        dimensionKey: dim.dimensionKey,
        dimensionValue: dim.dimensionValue,
        value: String(delta),
      })
      .onConflictDoUpdate({
        target: [
          analyticsKpiDaily.date,
          analyticsKpiDaily.metricKey,
          analyticsKpiDaily.dimensionKey,
          analyticsKpiDaily.dimensionValue,
        ],
        set: {
          value: sql`${analyticsKpiDaily.value} + ${delta}`,
          updatedAt: new Date(),
        },
      });
  }

  /** Aggregate order revenue/orders for a calendar day into KPI snapshots */
  async rollupCommerceKpis(date: string) {
    const dayStart = `${date}T00:00:00.000Z`;
    const dayEnd = `${date}T23:59:59.999Z`;

    const rows = (await this.db.execute(sql`
      SELECT
        COALESCE(SUM(total_amount), 0)::text AS revenue,
        COUNT(*)::int AS orders
      FROM orders
      WHERE created_at >= ${dayStart}::timestamptz
        AND created_at <= ${dayEnd}::timestamptz
        AND cancelled_at IS NULL
    `)) as unknown as Array<{ revenue: string; orders: number }>;

    const row = Array.isArray(rows) ? rows[0] : undefined;
    const revenue = row?.revenue ?? '0';
    const orders = Number(row?.orders ?? 0);
    const aov = orders > 0 ? (Number(revenue) / orders).toFixed(4) : '0';

    await this.upsertKpiDaily({ date, metricKey: 'revenue', value: revenue });
    await this.upsertKpiDaily({ date, metricKey: 'orders', value: orders });
    await this.upsertKpiDaily({ date, metricKey: 'aov', value: aov });

    return { revenue, orders, aov };
  }
}
