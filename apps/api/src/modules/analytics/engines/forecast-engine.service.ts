import { Injectable, NotFoundException } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { analyticsForecasts, createDatabase } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import { AnalyticsCommerceQueryService } from './analytics-commerce-query.service';

export type ForecastType = 'revenue' | 'demand' | 'inventory' | 'sales';

type SeriesPoint = {
  date: string;
  actual?: number | null;
  predicted: number;
  lower: number;
  upper: number;
};

/**
 * Phase 15.4 — lightweight forecasting (moving average + trend).
 * Configuration-driven horizon; no external ML dependency in v0.
 */
@Injectable()
export class ForecastEngineService {
  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly commerce: AnalyticsCommerceQueryService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  list(limit = 20) {
    return this.db
      .select()
      .from(analyticsForecasts)
      .orderBy(desc(analyticsForecasts.generatedAt))
      .limit(limit);
  }

  async get(id: string) {
    const [row] = await this.db.select().from(analyticsForecasts).where(eq(analyticsForecasts.id, id)).limit(1);
    if (!row) throw new NotFoundException('Forecast not found');
    return row;
  }

  async latest(type: ForecastType) {
    const [row] = await this.db
      .select()
      .from(analyticsForecasts)
      .where(eq(analyticsForecasts.forecastType, type))
      .orderBy(desc(analyticsForecasts.generatedAt))
      .limit(1);
    return row ?? null;
  }

  async generate(opts: {
    forecastType: ForecastType;
    horizonDays?: number;
    historyDays?: number;
    brandId?: string;
  }) {
    const horizonDays = opts.horizonDays ?? 30;
    const historyDays = opts.historyDays ?? 90;

    let history: Array<{ date: string; value: number }> = [];
    if (opts.forecastType === 'demand') {
      const rows = await this.commerce.demandSeries(historyDays);
      history = rows.map((r) => ({ date: r.date, value: Number(r.units) }));
    } else if (opts.forecastType === 'inventory') {
      const value = Number(await this.commerce.inventoryValue());
      const unitsOnHand = await this.commerce.inventoryUnitsOnHand();
      const demand = await this.commerce.demandSeries(historyDays);
      const avgDailyDemand =
        demand.length > 0 ? demand.reduce((s, r) => s + Number(r.units), 0) / demand.length : 0;
      const series = this.buildInventoryForecast(unitsOnHand, avgDailyDemand, horizonDays, demand);
      const summary = {
        currentInventoryValue: value,
        unitsOnHand,
        avgDailyDemand: Number(avgDailyDemand.toFixed(2)),
        daysOfCover:
          avgDailyDemand > 0 ? Number((unitsOnHand / avgDailyDemand).toFixed(1)) : null,
        riskSkus: await this.commerce.inventoryRiskSku(10),
        festivalHint: this.festivalHint(new Date()),
        model: 'depletion_moving_average',
      };

      const [row] = await this.db
        .insert(analyticsForecasts)
        .values({
          forecastType: 'inventory',
          horizonDays,
          model: 'depletion_moving_average',
          status: 'ready',
          brandId: opts.brandId,
          series,
          summary,
        })
        .returning();
      return row;
    } else {
      // revenue | sales
      const rows = await this.commerce.revenueSeries(historyDays);
      history = rows.map((r) => ({
        date: r.date,
        value: opts.forecastType === 'sales' ? Number(r.orders) : Number(r.revenue),
      }));
    }

    const predicted = this.movingAverageForecast(history, horizonDays, 7);
    const seasonal = this.detectWeeklySeasonality(history);
    const summary = {
      historyDays,
      horizonDays,
      lastActual: history[history.length - 1]?.value ?? 0,
      predictedTotal: Number(predicted.reduce((s, p) => s + p.predicted, 0).toFixed(2)),
      avgPredicted: predicted.length
        ? Number((predicted.reduce((s, p) => s + p.predicted, 0) / predicted.length).toFixed(2))
        : 0,
      trend: this.trendLabel(history),
      seasonality: seasonal,
      festivalHint: this.festivalHint(new Date()),
      model: 'moving_average_7d',
    };

    const series: SeriesPoint[] = [
      ...history.slice(-30).map((h) => ({
        date: h.date,
        actual: h.value,
        predicted: h.value,
        lower: h.value,
        upper: h.value,
      })),
      ...predicted,
    ];

    const [row] = await this.db
      .insert(analyticsForecasts)
      .values({
        forecastType: opts.forecastType,
        horizonDays,
        model: 'moving_average_7d',
        status: 'ready',
        brandId: opts.brandId,
        series,
        summary,
      })
      .returning();
    return row;
  }

  private buildInventoryForecast(
    currentValue: number,
    avgDailyDemand: number,
    horizonDays: number,
    demandHistory: Array<{ date: string; units: number }>,
  ): SeriesPoint[] {
    const historyPoints: SeriesPoint[] = demandHistory.slice(-30).map((d) => ({
      date: d.date,
      actual: Number(d.units),
      predicted: Number(d.units),
      lower: Number(d.units),
      upper: Number(d.units),
    }));
    const burn = avgDailyDemand || 1;
    const predicted: SeriesPoint[] = [];
    let level = currentValue;
    const start = new Date();
    for (let i = 1; i <= horizonDays; i++) {
      const dt = new Date(start);
      dt.setDate(dt.getDate() + i);
      level = Math.max(0, level - burn);
      const date = dt.toISOString().slice(0, 10);
      predicted.push({
        date,
        predicted: Number(level.toFixed(2)),
        lower: Number(Math.max(0, level - burn * 2).toFixed(2)),
        upper: Number((level + burn).toFixed(2)),
      });
    }
    return [...historyPoints, ...predicted];
  }

  private movingAverageForecast(history: Array<{ date: string; value: number }>, horizon: number, window: number) {
    const values = history.map((h) => h.value);
    const recent = values.slice(-window);
    const base = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : 0;
    const trend =
      values.length >= window * 2
        ? (recent.reduce((a, b) => a + b, 0) / recent.length -
            values.slice(-window * 2, -window).reduce((a, b) => a + b, 0) / window) /
          window
        : 0;

    const out: SeriesPoint[] = [];
    const start = history.length
      ? new Date(history[history.length - 1]!.date)
      : new Date();
    for (let i = 1; i <= horizon; i++) {
      const dt = new Date(start);
      dt.setDate(dt.getDate() + i);
      const predicted = Math.max(0, base + trend * i);
      const volatility = recent.length
        ? Math.sqrt(recent.reduce((s, v) => s + (v - base) ** 2, 0) / recent.length)
        : predicted * 0.1;
      out.push({
        date: dt.toISOString().slice(0, 10),
        predicted: Number(predicted.toFixed(2)),
        lower: Number(Math.max(0, predicted - volatility * 1.5).toFixed(2)),
        upper: Number((predicted + volatility * 1.5).toFixed(2)),
      });
    }
    return out;
  }

  private trendLabel(history: Array<{ date: string; value: number }>) {
    if (history.length < 14) return 'insufficient_data';
    const mid = Math.floor(history.length / 2);
    const first = history.slice(0, mid);
    const second = history.slice(mid);
    const a = first.reduce((s, h) => s + h.value, 0) / first.length;
    const b = second.reduce((s, h) => s + h.value, 0) / second.length;
    if (b > a * 1.05) return 'up';
    if (b < a * 0.95) return 'down';
    return 'stable';
  }

  private detectWeeklySeasonality(history: Array<{ date: string; value: number }>) {
    const byDow: number[] = Array(7).fill(0);
    const counts: number[] = Array(7).fill(0);
    for (const h of history) {
      const dow = new Date(h.date).getUTCDay();
      byDow[dow]! += h.value;
      counts[dow]! += 1;
    }
    return byDow.map((sum, i) => ({
      day: i,
      avg: counts[i]! > 0 ? Number((sum / counts[i]!).toFixed(2)) : 0,
    }));
  }

  private festivalHint(now: Date) {
    const m = now.getUTCMonth() + 1;
    const d = now.getUTCDate();
    // India toy retail planning hints (config-like; not hardcoded report metrics)
    if (m === 10 || m === 11) return 'Diwali / festive season — elevate inventory & marketing forecasts';
    if (m === 12 || (m === 1 && d <= 15)) return 'Holiday / New Year demand uplift likely';
    if (m === 8 || m === 9) return 'Back-to-school / Rakhi adjacent gifting window';
    return 'No major festival cluster in near term';
  }
}
