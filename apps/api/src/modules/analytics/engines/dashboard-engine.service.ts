import { Injectable, NotFoundException } from '@nestjs/common';
import { AnalyticsRepository } from '../analytics.repository';
import { MetricRegistryService } from './metric-registry.service';
import { AnalyticsCommerceQueryService } from './analytics-commerce-query.service';
import { RedisService } from '../../../redis/redis.module';
import { CACHE_TTL } from '../../../common/constants';

type Layout = {
  cards?: Array<{ metricKey: string; visualization?: string; label?: string }>;
  charts?: Array<{ metricKey: string; visualization?: string; title?: string }>;
  sections?: string[];
};

/** Phase 15.2 — config-driven business dashboards */
@Injectable()
export class DashboardEngineService {
  constructor(
    private readonly repo: AnalyticsRepository,
    private readonly registry: MetricRegistryService,
    private readonly commerce: AnalyticsCommerceQueryService,
    private readonly redis: RedisService,
  ) {}

  async list() {
    return this.registry.listDashboards();
  }

  async resolve(slug: string, days = 30) {
    const cacheKey = `analytics:dashboard:v2:${slug}:${days}`;
    const cached = await this.redis.getJson(cacheKey).catch(() => null);
    if (cached) return cached;

    const definition = await this.registry.getDashboard(slug);
    if (!definition) {
      // Dashboard definitions table may not be seeded yet — return a minimal payload
      // so the frontend gets data rather than a 500/404.
      const kpis = await this.commerce.executiveKpis(days).catch(() => ({
        revenue: '0', orders: 0, customers: 0, averageOrderValue: '0',
        conversionRate: '0', refundRate: '0', returnRate: '0',
        inventoryValue: '0', grossProfit: '0', netProfit: '0',
        refunds: 0, returns: 0, repeatCustomers: 0,
      }));
      const series = await this.commerce.revenueSeries(days).catch(() => []);
      return {
        slug, name: slug, description: null, dashboardType: 'executive',
        range: { days, from: new Date(Date.now() - days * 86400000).toISOString().slice(0, 10), to: new Date().toISOString().slice(0, 10) },
        kpis, cards: [], charts: [{ metricKey: 'revenue', title: 'Revenue', data: series.map((r: { date: string; revenue: string | number; orders: number }) => ({ date: r.date, value: Number(r.revenue) })) }],
        sections: {},
      };
    }

    const layout = (definition.layout ?? {}) as Layout;
    const sections = await this.resolveSections(slug, layout.sections ?? [], days);
    const kpis = await this.commerce.executiveKpis(days);
    const series = await this.commerce.revenueSeries(days);

    const cardValues: Record<string, string | number> = {
      revenue: kpis.revenue,
      orders: kpis.orders,
      customers: kpis.customers,
      aov: kpis.averageOrderValue,
      conversion_rate: kpis.conversionRate,
      refunds: kpis.refunds,
      returns: kpis.returns,
      product_views: Number(sections.productViewsTotal ?? 0),
      add_to_carts: Number(sections.addToCartsTotal ?? 0),
      gross_profit: kpis.grossProfit,
      net_profit: kpis.netProfit,
      inventory_value: kpis.inventoryValue,
      repeat_customers: Number(kpis.repeatCustomers ?? 0),
    };

    const cards = (layout.cards ?? []).map((c) => ({
      ...c,
      label: c.label ?? c.metricKey,
      value: cardValues[c.metricKey] ?? null,
    }));

    const charts = (layout.charts ?? []).map((c) => ({
      ...c,
      data: series.map((r) => ({
        date: r.date,
        value: c.metricKey === 'orders' ? r.orders : Number(r.revenue),
      })),
    }));

    const payload = {
      slug: definition.slug,
      name: definition.name,
      description: definition.description,
      dashboardType: definition.dashboardType,
      range: {
        days,
        from: new Date(Date.now() - days * 86400000).toISOString().slice(0, 10),
        to: new Date().toISOString().slice(0, 10),
      },
      kpis,
      cards,
      charts,
      sections,
      layout,
    };

    await this.redis.setJson(cacheKey, payload, CACHE_TTL.SHORT);
    return payload;
  }

  private async resolveSections(slug: string, sections: string[], days: number) {
    const out: Record<string, unknown> = {};

    const need = new Set(sections);
    if (slug === 'executive' || need.has('top_categories') || need.has('sales_by_category')) {
      out.topCategories = await this.commerce.salesByCategory(days, 10);
      out.salesByCategory = out.topCategories;
    }
    if (slug === 'executive' || need.has('top_brands') || need.has('sales_by_brand')) {
      out.topBrands = await this.commerce.salesByBrand(days, 10);
      out.salesByBrand = out.topBrands;
    }
    if (
      slug === 'executive' ||
      slug === 'sales' ||
      need.has('top_products') ||
      need.has('best_sellers')
    ) {
      out.topProducts = await this.commerce.topProducts(days, 10);
      out.bestSellers = out.topProducts;
    }
    if (slug === 'executive' || need.has('repeat_customers')) {
      const kpis = await this.commerce.executiveKpis(days);
      out.repeatCustomers = {
        count: kpis.repeatCustomers,
        rate: kpis.repeatPurchaseRate,
      };
    }
    if (slug === 'sales' || need.has('period_compare')) {
      const current = await this.commerce.executiveKpis(days);
      const prior = await this.commerce.executiveKpis(days * 2);
      // Rough prior-window estimate: full 2x window minus current
      const priorRevenue = Math.max(0, Number(prior.revenue) - Number(current.revenue));
      const priorOrders = Math.max(0, prior.orders - current.orders);
      out.periodCompare = {
        revenueGrowthPct:
          priorRevenue > 0
            ? (((Number(current.revenue) - priorRevenue) / priorRevenue) * 100).toFixed(2)
            : null,
        orderGrowthPct:
          priorOrders > 0
            ? (((current.orders - priorOrders) / priorOrders) * 100).toFixed(2)
            : null,
      };
    }
    if (slug === 'customers' || need.has('acquisition') || need.has('new_vs_returning')) {
      out.acquisition = await this.commerce.customerAcquisitionSeries(days);
      const kpis = await this.commerce.executiveKpis(days);
      out.newVsReturning = {
        newCustomers: kpis.newCustomers,
        repeatCustomers: kpis.repeatCustomers,
      };
    }
    if (slug === 'customers' || need.has('top_customers') || need.has('repeat_rate')) {
      out.topCustomers = await this.commerce.topCustomers(days, 15);
      const kpis = await this.commerce.executiveKpis(days);
      out.repeatRate = kpis.repeatPurchaseRate;
    }
    if (slug === 'products' || need.has('slow_movers')) {
      out.slowMovers = await this.commerce.slowMovers(Math.max(days, 90), 15);
    }
    if (slug === 'products' || need.has('most_viewed')) {
      const viewed = await this.commerce.mostViewed(days, 15);
      out.mostViewed = viewed;
      out.productViewsTotal = viewed.reduce((s, r) => s + Number(r.views), 0);
      out.addToCartsTotal = viewed.reduce((s, r) => s + Number(r.addToCarts), 0);
    }
    if (slug === 'products' || need.has('high_return')) {
      out.highReturn = await this.commerce.highReturnProducts(Math.max(days, 90), 15);
    }

    // KPI series from materialization when present
    const to = new Date().toISOString().slice(0, 10);
    const from = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    out.kpiSeries = await this.repo.listKpis({ from, to });

    return out;
  }
}
