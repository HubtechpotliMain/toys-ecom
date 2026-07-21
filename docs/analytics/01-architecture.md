# Document 015 — Enterprise Analytics & Business Intelligence Platform

**Document:** 015  
**Version:** 1.0  
**Last updated:** July 21, 2026  
**Phase in focus:** 15.1 — Analytics Foundation

---

## Executive Summary

Domain platforms (PIM, OMS, Marketing, Search, SEO, CMS, AI, WMS) already expose local analytics. Document 015 elevates analytics into a **central Enterprise Analytics & BI Platform** so every important business event flows through one pipeline, and dashboards/reports/forecasts/alerts/AI insights share a single source of truth.

**Target scale:** 5,000+ products · 100k customers · 10k concurrent · multi-brand · AI-powered · production-ready.

**This platform does not own commerce logic.** It consumes events and configuration-driven metric definitions.

---

## Architecture Principle (CTO)

```
Products ─┐
Orders ───┤
Marketing ┤
Search ───┤
SEO ──────┤
CMS ──────┤
AI ───────┤
WMS ──────┤
Customers ┘
      │
      ▼
Event Gateway
      │
      ▼
Analytics Platform
      │
      ├── Dashboards (config-driven)
      ├── Reports (config-driven)
      ├── Forecasts
      ├── Alerts
      └── AI Insights
```

Never hardcode reports. Metrics, dashboards, and report layouts are stored as configuration rows and interpreted by engines.

---

## Independence & Integration

| Platform | Relationship |
|----------|--------------|
| **OMS / Orders** | Emits `order.*`, `checkout.*`, refund/return events |
| **Catalog / PIM** | Emits `product.*`, category views; PLM product scores remain domain-owned |
| **Marketing** | Emits campaign/coupon/loyalty events; Marketing Event Bus stays for automations |
| **Search** | Emits `search.performed`, `search.clicked`, zero-result signals |
| **SEO** | Emits organic/index signals (or syncs daily snapshots) |
| **CMS** | Emits page/blog view events (domain content analytics may fan-in) |
| **AI** | Emits usage/cost/latency events for AI Analytics dashboards |
| **WMS / Inventory** | Emits stock risk / movement aggregates for inventory KPIs |
| **Customers / Auth** | Emits register/login/loyalty events |

Domain modules **publish events**; they do not write BI tables directly.

---

## Pipeline

```
Application Events
      ↓
Event Gateway (validate + persist + enqueue)
      ↓
Analytics Service
      ↓
Event Queue (BullMQ `analytics`)
      ↓
Analytics Database (event_tracking + KPI rollups)
      ↓
Report Engine (15.3) / Dashboard Engine (15.2)
      ↓
AI Insights (15.5) / Alert Engine (15.6)
```

---

## Core Modules

| Module | Responsibility | Phase |
|--------|----------------|-------|
| **Event Gateway** | Ingest, idempotency, queue | 15.1 |
| **Metric Registry** | Config-driven metric definitions | 15.1 |
| **Dashboard Engine** | Resolve dashboard configs → KPI cards/charts | 15.2 |
| **Report Builder** | Custom/saved/scheduled reports + export | 15.3 |
| **Forecast Engine** | Revenue/demand/inventory forecasts | 15.4 |
| **AI Insights** | Summaries & recommendations via AI Platform | 15.5 |
| **Alert Engine** | Threshold monitors + notifications | 15.6 |

---

## Module Structure

```
apps/api/src/modules/analytics/
  analytics.module.ts
  analytics.controller.ts
  dashboard.controller.ts
  reports.controller.ts
  analytics.service.ts
  analytics.repository.ts
  analytics.constants.ts
  dto/
  events/
    analytics-event.types.ts
    analytics-event-gateway.service.ts
    analytics-event.publisher.ts
  engines/
    event-processor.service.ts
    kpi-rollup.service.ts
    metric-registry.service.ts
    dashboard-engine.service.ts
```

---

## Database (canonical)

| Table | Purpose |
|-------|---------|
| `event_tracking` | Immutable business event log (enhanced) |
| `analytics_metric_definitions` | Config-driven metrics (no hardcoded reports) |
| `analytics_dashboard_definitions` | Config-driven dashboard layouts |
| `analytics_kpi_daily` | Generic daily KPI materialization |
| `product_analytics_daily` | Product rollups (existing) |
| `search_analytics_daily` | Search rollups (existing) |
| `customer_analytics` | Customer LTV cache (existing) |
| `order_analytics` | Order attribution (existing) |
| `conversion_funnels` | Funnel steps (existing) |
| `revenue_reports` | Daily revenue (existing) |
| `dashboard_snapshots` | Point-in-time metric snapshots (existing) |

---

## Performance

- BullMQ `analytics` queue for async event processing
- Redis cache for dashboard payloads (`CACHE_TTL.SHORT/MEDIUM`)
- Daily KPI rollup job on `analytics` queue
- Existing `analytics-rollup` queue remains for PLM product score refresh

---

## Security

| Permission | Use |
|------------|-----|
| `analytics:read` | Dashboards, events browse, metric defs |
| `analytics:write` | Manual emit, config mutations (later) |
| `analytics:export` | Export center (15.3) |
| `analytics:manage` | Alert/report admin (15.3+) |

Multi-brand isolation via optional `brand_id` on events and KPI rows.

---

## Phase Roadmap

| Phase | Scope |
|-------|-------|
| **15.1** | Event Gateway, event catalog, DB enhancements, queue, metric registry, foundation admin |
| **15.2** | Executive / Sales / Customer / Product dashboards |
| **15.3** | Report builder, saved/scheduled reports, export center |
| **15.4** | Forecasting (revenue, demand, inventory) |
| **15.5** | AI Insights (summaries, recommendations, feedback) |
| **15.6** | Alerts, KPI monitoring, incremental aggregation, cache tuning |
