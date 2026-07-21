import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { analyticsInsights, createDatabase } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import { AiGatewayService } from '../../ai/gateway/ai-gateway.service';
import { AnalyticsCommerceQueryService } from './analytics-commerce-query.service';
import { ForecastEngineService } from './forecast-engine.service';

export type InsightType =
  | 'executive_summary'
  | 'revenue'
  | 'customer'
  | 'marketing'
  | 'inventory';

const INSIGHT_PROMPTS: Record<InsightType, { title: string; focus: string }> = {
  executive_summary: {
    title: 'Executive Summary',
    focus: 'Overall business health, top risks, and 3 priority actions for leadership',
  },
  revenue: {
    title: 'Revenue Insights',
    focus: 'Revenue trends, AOV, category/brand mix, and growth opportunities',
  },
  customer: {
    title: 'Customer Insights',
    focus: 'Acquisition, repeat purchase, retention risks, and VIP opportunities',
  },
  marketing: {
    title: 'Marketing Recommendations',
    focus: 'Promo effectiveness signals, funnel leaks, and campaign suggestions for Indian toy retail',
  },
  inventory: {
    title: 'Inventory Optimization',
    focus: 'Stock risk, slow movers, days of cover, and replenishment priorities',
  },
};

/** Phase 15.5 — AI Insights via AI Platform gateway (no duplicate LLM logic) */
@Injectable()
export class AiInsightsEngineService {
  private readonly logger = new Logger(AiInsightsEngineService.name);

  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly gateway: AiGatewayService,
    private readonly commerce: AnalyticsCommerceQueryService,
    private readonly forecasts: ForecastEngineService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  list(limit = 30) {
    return this.db
      .select()
      .from(analyticsInsights)
      .orderBy(desc(analyticsInsights.createdAt))
      .limit(limit);
  }

  async get(id: string) {
    const [row] = await this.db.select().from(analyticsInsights).where(eq(analyticsInsights.id, id)).limit(1);
    if (!row) throw new NotFoundException('Insight not found');
    return row;
  }

  async generate(opts: {
    insightType: InsightType;
    days?: number;
    generatedBy?: string;
    brandId?: string;
  }) {
    const days = opts.days ?? 30;
    const meta = INSIGHT_PROMPTS[opts.insightType] ?? INSIGHT_PROMPTS.executive_summary;
    const snapshot = await this.buildSnapshot(opts.insightType, days);

    let parsed: {
      title?: string;
      summary?: string;
      recommendations?: Array<{ action: string; rationale?: string; priority?: string }>;
    } = {};
    let correlationId: string | undefined;
    let model: string | undefined;
    let provider: string | undefined;

    try {
      const result = await this.gateway.complete({
        module: 'analytics',
        feature: `insight_${opts.insightType}`,
        promptSlug: `analytics.insight_${opts.insightType}`,
        variables: {
          focus: meta.focus,
          days,
          metricsJson: JSON.stringify(snapshot),
        },
        responseFormat: 'json',
        userId: opts.generatedBy,
        skipCache: true,
        temperature: 0.4,
        maxTokens: 1200,
      });

      parsed = (result.parsed ?? this.safeParse(result.content)) as typeof parsed;
      correlationId = result.correlationId;
      model = result.model;
      provider = result.provider;
    } catch (err) {
      this.logger.warn(`Prompt insight failed, trying messages fallback: ${String(err)}`);
      try {
        const result = await this.gateway.complete({
          module: 'analytics',
          feature: `insight_${opts.insightType}`,
          messages: [
            {
              role: 'system',
              content:
                'You are the Analytics Insights engine for Khilona Junction, a premium Indian toy ecommerce brand. Return JSON only. Be concise, actionable, and grounded in the provided metrics. Do not invent exact numbers not present in the snapshot.',
            },
            {
              role: 'user',
              content: JSON.stringify({
                task: 'generate_business_insight',
                insightType: opts.insightType,
                focus: meta.focus,
                days,
                metrics: snapshot,
                schema: {
                  title: 'string',
                  summary: 'string (2-4 sentences)',
                  recommendations: [{ action: 'string', rationale: 'string', priority: 'high|medium|low' }],
                },
              }),
            },
          ],
          responseFormat: 'json',
          userId: opts.generatedBy,
          skipCache: true,
          temperature: 0.4,
          maxTokens: 1200,
        });
        parsed = (result.parsed ?? this.safeParse(result.content)) as typeof parsed;
        correlationId = result.correlationId;
        model = result.model;
        provider = result.provider;
      } catch (err2) {
        this.logger.warn(`AI insight generation failed, using heuristic fallback: ${String(err2)}`);
        parsed = this.heuristicFallback(opts.insightType, snapshot, meta.title);
      }
    }

    const [row] = await this.db
      .insert(analyticsInsights)
      .values({
        insightType: opts.insightType,
        title: parsed.title ?? meta.title,
        summary: parsed.summary ?? 'Insight generated from current KPIs.',
        recommendations: parsed.recommendations ?? [],
        metricsSnapshot: snapshot,
        status: 'ready',
        correlationId,
        model,
        provider,
        generatedBy: opts.generatedBy,
        brandId: opts.brandId,
      })
      .returning();

    return row;
  }

  async submitFeedback(id: string, feedback: 'useful' | 'not_useful' | 'inaccurate', note?: string) {
    const [row] = await this.db
      .update(analyticsInsights)
      .set({
        feedback,
        feedbackNote: note,
        updatedAt: new Date(),
      })
      .where(eq(analyticsInsights.id, id))
      .returning();
    if (!row) throw new NotFoundException('Insight not found');
    return row;
  }

  private async buildSnapshot(type: InsightType, days: number) {
    const kpis = await this.commerce.executiveKpis(days);
    const base = {
      days,
      kpis,
      generatedAt: new Date().toISOString(),
    };

    if (type === 'revenue' || type === 'executive_summary') {
      return {
        ...base,
        topCategories: await this.commerce.salesByCategory(days, 5),
        topProducts: await this.commerce.topProducts(days, 5),
        revenueSeriesTail: (await this.commerce.revenueSeries(days)).slice(-7),
      };
    }
    if (type === 'customer') {
      return {
        ...base,
        topCustomers: await this.commerce.topCustomers(days, 5),
        acquisitionTail: (await this.commerce.customerAcquisitionSeries(days)).slice(-7),
      };
    }
    if (type === 'inventory') {
      const forecast = await this.forecasts.latest('inventory');
      return {
        ...base,
        inventoryValue: kpis.inventoryValue,
        riskSkus: await this.commerce.inventoryRiskSku(8),
        slowMovers: await this.commerce.slowMovers(90, 5),
        forecastSummary: forecast?.summary ?? null,
      };
    }
    // marketing
    return {
      ...base,
      topBrands: await this.commerce.salesByBrand(days, 5),
      funnelHint: {
        conversionRate: kpis.conversionRate,
        refundRate: kpis.refundRate,
        returnRate: kpis.returnRate,
      },
    };
  }

  private safeParse(content: string) {
    try {
      return JSON.parse(content) as Record<string, unknown>;
    } catch {
      return { summary: content.slice(0, 800), recommendations: [] };
    }
  }

  private heuristicFallback(
    type: InsightType,
    snapshot: Record<string, unknown>,
    title: string,
  ) {
    const kpis = (snapshot.kpis ?? {}) as Record<string, unknown>;
    return {
      title,
      summary: `Over the last period, revenue is ${kpis.revenue ?? 'n/a'} across ${kpis.orders ?? 0} orders (AOV ${kpis.averageOrderValue ?? 'n/a'}). Conversion ${kpis.conversionRate ?? 'n/a'}%, return rate ${kpis.returnRate ?? 'n/a'}%. Review top categories and inventory risk for next actions.`,
      recommendations: [
        {
          action: type === 'inventory' ? 'Replenish low-stock hero SKUs' : 'Protect AOV with bundles on best sellers',
          rationale: 'Derived from current KPI snapshot (AI gateway unavailable)',
          priority: 'high',
        },
        {
          action: 'Review return drivers on high-return products',
          rationale: `Return rate at ${kpis.returnRate ?? 'n/a'}%`,
          priority: 'medium',
        },
        {
          action: 'Accelerate acquisition campaigns if new customers are soft',
          rationale: `New customers: ${kpis.newCustomers ?? 0}`,
          priority: 'medium',
        },
      ],
    };
  }
}
