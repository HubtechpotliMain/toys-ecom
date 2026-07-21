# Document 015 — Analytics Implementation Plan

## Current State

| Area | Status |
|------|--------|
| Event Gateway + queue + metric registry | **15.1 done** |
| Executive / Sales / Customer / Product dashboards | **15.2 done** |
| Report builder + saved/scheduled + export | **15.3 done** |
| Revenue / demand / inventory / sales forecasts | **15.4 done** |
| AI Insights | **15.5 done** |
| Alerts & performance tuning | **15.6 done** |

## Phase checklist

### 15.1 — Analytics Foundation

- [x] Event Gateway, catalog, migration 0038, admin hub

### 15.2 — Business Dashboards

- [x] Config-driven executive/sales/customers/products dashboards

### 15.3 — Report Builder

- [x] Report definitions, run, saved/scheduled, CSV export (0039)

### 15.4 — Forecasting

- [x] Revenue/sales/demand/inventory forecasts + festival hints

### 15.5 — AI Insights

- [x] `analytics_insights` table (migration 0040)
- [x] `AiInsightsEngineService` via AI Gateway (`module: analytics`)
- [x] Types: executive_summary, revenue, customer, marketing, inventory
- [x] Heuristic fallback when AI unavailable
- [x] Feedback loop (useful / not_useful / inaccurate)
- [x] Admin `/analytics/insights`

### 15.6 — Alerts & Performance

- [x] Config-driven `analytics_alert_rules` + `analytics_alert_events`
- [x] Seed rules: low revenue, sales spike/drop, inventory risk, return rate, AI budget, search errors
- [x] Hourly `evaluate-alerts` BullMQ job
- [x] Incremental aggregation + dashboard snapshots + cache warm/invalidate
- [x] `analytics_aggregation_runs` audit
- [x] Admin `/analytics/alerts` + `/analytics/performance`
- [x] Hot-path indexes on `event_tracking` / `orders`
