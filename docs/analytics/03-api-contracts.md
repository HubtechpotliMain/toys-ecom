# Document 015 — Analytics API Contracts

**Base:** `/v1`  
**Response:** `{ success, data, error, meta? }`

## Public (Event Ingest)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/analytics/events` | Optional JWT | Track single event |
| POST | `/analytics/events/batch` | Optional JWT | Track up to 50 events |

## Admin — Foundation (15.1)

| Method | Path | Permission |
|--------|------|------------|
| GET | `/admin/analytics/dashboard` | analytics:read |
| GET | `/admin/dashboard/stats` | analytics:read |
| GET | `/admin/reports/summary?range=` | analytics:read |
| GET | `/admin/analytics/overview` | analytics:read |
| GET | `/admin/analytics/events` | analytics:read |
| GET | `/admin/analytics/metrics` | analytics:read |
| GET | `/admin/analytics/catalog` | analytics:read |
| GET | `/admin/analytics/kpis` | analytics:read |
| POST | `/admin/analytics/events` | analytics:write |
| POST | `/admin/analytics/rollup` | analytics:manage |

## Admin — Dashboards (15.2)

| Method | Path | Permission |
|--------|------|------------|
| GET | `/admin/analytics/dashboards` | analytics:read |
| GET | `/admin/analytics/dashboards/:slug?days=` | analytics:read |

Slugs: `executive`, `sales`, `customers`, `products`

## Admin — Reports (15.3)

| Method | Path | Permission |
|--------|------|------------|
| GET/POST | `/admin/analytics/reports` | read / write |
| GET/PATCH | `/admin/analytics/reports/:idOrSlug` | read / write |
| POST | `/admin/analytics/reports/:idOrSlug/run` | analytics:read |
| GET/POST | `/admin/analytics/saved-reports` | read / write |
| DELETE | `/admin/analytics/saved-reports/:id` | analytics:write |
| GET/POST | `/admin/analytics/scheduled-reports` | read / manage |
| PATCH | `/admin/analytics/scheduled-reports/:id` | analytics:manage |
| GET/POST | `/admin/analytics/export` | analytics:export |
| GET | `/admin/analytics/export/:id` | analytics:export |
| GET | `/admin/analytics/export/:id/download` | analytics:export |

## Admin — Forecasts (15.4)

| Method | Path | Permission |
|--------|------|------------|
| GET | `/admin/analytics/forecast` | analytics:read |
| GET | `/admin/analytics/forecast/latest/:type` | analytics:read |
| GET | `/admin/analytics/forecast/:id` | analytics:read |
| POST | `/admin/analytics/forecast` | analytics:manage |

Types: `revenue`, `demand`, `inventory`, `sales`

## Admin — AI Insights (15.5)

| Method | Path | Permission |
|--------|------|------------|
| GET | `/admin/analytics/insights` | analytics:read |
| GET | `/admin/analytics/insights/:id` | analytics:read |
| POST | `/admin/analytics/insights` | analytics:write |
| POST | `/admin/analytics/insights/:id/feedback` | analytics:write |

Body `insightType`: `executive_summary` \| `revenue` \| `customer` \| `marketing` \| `inventory`

## Admin — Alerts & Performance (15.6)

| Method | Path | Permission |
|--------|------|------------|
| GET | `/admin/analytics/alerts/rules` | analytics:read |
| PATCH | `/admin/analytics/alerts/rules/:id` | analytics:manage |
| GET | `/admin/analytics/alerts` | analytics:read |
| POST | `/admin/analytics/alerts/evaluate` | analytics:manage |
| POST | `/admin/analytics/alerts/:id/acknowledge` | analytics:write |
| POST | `/admin/analytics/alerts/:id/resolve` | analytics:manage |
| POST | `/admin/analytics/aggregate` | analytics:manage |
| GET | `/admin/analytics/performance` | analytics:read |
| GET | `/admin/analytics/aggregation-runs` | analytics:read |
