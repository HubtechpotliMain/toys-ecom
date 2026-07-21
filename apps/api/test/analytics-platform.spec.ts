import { describe, expect, it } from 'vitest';
import {
  ANALYTICS_EVENT_CATALOG,
  FUNNEL_STEP_BY_EVENT,
  MAX_BATCH_EVENTS,
  compareAlertThreshold,
} from '../src/modules/analytics/analytics.constants';
import { ReportEngineService } from '../src/modules/analytics/engines/report-engine.service';

describe('Analytics Foundation (15.1)', () => {
  it('exposes core event catalog', () => {
    expect(ANALYTICS_EVENT_CATALOG).toContain('order.placed');
    expect(ANALYTICS_EVENT_CATALOG).toContain('product.viewed');
    expect(ANALYTICS_EVENT_CATALOG).toContain('search.performed');
    expect(ANALYTICS_EVENT_CATALOG.length).toBeGreaterThanOrEqual(20);
  });

  it('maps purchase funnel steps', () => {
    expect(FUNNEL_STEP_BY_EVENT['product.viewed']?.step).toBe('view');
    expect(FUNNEL_STEP_BY_EVENT['order.placed']?.step).toBe('order');
  });

  it('limits batch ingest size', () => {
    expect(MAX_BATCH_EVENTS).toBe(50);
  });
});

describe('Report Engine CSV (15.3)', () => {
  it('serializes rows to CSV with escaping', () => {
    const svc = Object.create(ReportEngineService.prototype) as ReportEngineService;
    const csv = svc.toCsv(['name', 'note'], [
      { name: 'Blocks', note: 'hello, "world"' },
      { name: 'Plain', note: 'ok' },
    ]);
    expect(csv).toContain('name,note');
    expect(csv).toContain('"hello, ""world"""');
    expect(csv.split('\n')).toHaveLength(3);
  });
});

describe('Forecast helpers (15.4)', () => {
  it('moving average produces horizon length', async () => {
    const { ForecastEngineService } = await import(
      '../src/modules/analytics/engines/forecast-engine.service'
    );
    const proto = ForecastEngineService.prototype as unknown as {
      movingAverageForecast: (
        history: Array<{ date: string; value: number }>,
        horizon: number,
        window: number,
      ) => Array<{ date: string; predicted: number }>;
    };
    const history = Array.from({ length: 21 }, (_, i) => ({
      date: `2026-06-${String(i + 1).padStart(2, '0')}`,
      value: 100 + i,
    }));
    const out = proto.movingAverageForecast.call({}, history, 14, 7);
    expect(out).toHaveLength(14);
    expect(out[0]!.predicted).toBeGreaterThan(0);
  });
});

describe('Alert thresholds (15.6)', () => {
  it('evaluates operators', () => {
    expect(compareAlertThreshold('lt', 100, 5000)).toBe(true);
    expect(compareAlertThreshold('gt', 120, 100)).toBe(true);
    expect(compareAlertThreshold('gte', 8, 8)).toBe(true);
    expect(compareAlertThreshold('lt', 6000, 5000)).toBe(false);
  });
});

describe('AI Insights types (15.5)', () => {
  it('exports insights engine', async () => {
    const mod = await import('../src/modules/analytics/engines/ai-insights-engine.service');
    expect(mod.AiInsightsEngineService).toBeDefined();
  });
});
