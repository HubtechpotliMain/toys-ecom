# OMS Phase 9.4 — Analytics & Enterprise Features

**Document:** 009.4  
**Version:** 1.0  
**Last updated:** July 20, 2026

## Scope

| Capability | Delivery |
|---|---|
| **KPIs** | `/admin/orders/analytics/kpis` + Admin `/oms` |
| **Reports** | Channel / warehouse / payment / status / daily + returns |
| **Bulk ops** | Status update, cancel (max 100), CSV export (max 2000) |
| **Order search** | Prefix-friendly order # + email/phone/name |
| **Order filters** | Status, payment, method, channel, warehouse, dates, sort, page |
| **SLA dashboards** | Aging buckets, breaches, packing/return TAT, stage averages |
| **Perf** | Migration `0026_oms_analytics_perf` indexes |

## SLA thresholds (hours)

| Stage | Statuses | Threshold |
|---|---|---|
| Confirm | pending | 4h |
| Pack | confirmed → ready_to_ship | 24h |
| Ship | shipped / out_for_delivery | 48h |
| Return QC | received → qc done | 48h |

## Admin surfaces

- `/orders` — advanced filters, selection, bulk status/cancel, export
- `/oms` — KPI strip, SLA aging + breaches, operational reports

## APIs

```
GET  /admin/orders/analytics/kpis?range=7d|30d|90d
GET  /admin/orders/analytics/sla
GET  /admin/orders/analytics/reports?range=…
POST /admin/orders/bulk/status   { orderIds, status, notes? }
POST /admin/orders/bulk/cancel   { orderIds, reason? }
POST /admin/orders/export        { orderIds? | filters? }
```

## Out of scope (later)

- Async bulk job queue (PLM-style)
- Wallet ledger / exchange fulfillment
- Courier cost/ETA allocation scoring
- Payment provider abstraction
