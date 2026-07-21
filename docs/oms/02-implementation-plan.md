# OMS Implementation Plan

**Document:** 009 — Implementation Plan  
**Version:** 1.0  
**Last updated:** July 20, 2026

---

## Phase Overview

| Phase | Name | Focus |
|-------|------|-------|
| **9.1** | Order Core | Engine, lifecycle, timeline, checkout integration, admin list |
| **9.2** | Fulfillment | Packaging queue, shipment engine, tracking polish |
| **9.3** | Post-Purchase | Returns admin, refund engine, invoices/credit notes |
| **9.4** | Scale & Intelligence | Warehouse allocation, bulk ops, analytics, AI |

---

## Phase 9.1 — Order Core (Current)

### Deliverables
- [x] Architecture document
- [x] Schema migration `0023_oms_foundation`
- [x] Order lifecycle state machine
- [x] OrderEngineService + timeline enrichment
- [x] Checkout / cancel / payment-fail / shipping / refund wired to engine
- [x] Admin enriched list (search, filters, KPIs, customer join)
- [x] Admin detail with timeline + status actions
- [x] Extended RBAC permissions
- [x] Unit tests for lifecycle transitions

### Out of scope (later phases)
- Packing queue UI
- Auto warehouse allocation
- Partial refund/return engines
- Bulk invoice/label printing
- OMS analytics dashboards

---

## Phase 9.2 — Fulfillment (Current)

### Deliverables
- [x] Warehouse allocation scoring + admin override
- [x] Packing queue / start / complete / packing slip
- [x] Shiprocket create shipment (persist shipment_id)
- [x] AWB assign (fixed order-id wiring)
- [x] Label generation + tracking URL
- [x] Mark shipped + webhook timeline bridge
- [x] Admin Fulfillment page + order detail shipping panel
- [x] Migration `0024_fulfillment_shipping`

## Phase 9.3 — Post-Purchase (Current)

### Deliverables
- [x] Return workflow: approve / reject / pickup / receive / QC
- [x] QC dispositions → WMS restock / damage / blocked
- [x] Refund engine (full/partial, original/manual/wallet-ready)
- [x] Credit notes (CN-* PDF)
- [x] Exchange-ready rows on return
- [x] Admin returns UI + KPIs
- [x] Migration `0025_returns_refunds`
- [x] Order status `partially_returned` / `partially_refunded`

## Phase 9.4 — Analytics & Enterprise (Current)

### Deliverables
- [x] OMS KPI endpoint + `/oms` admin dashboard
- [x] Operational reports (status / channel / payment / warehouse / daily / returns)
- [x] SLA aging buckets, breaches, packing & return QC TAT
- [x] Bulk status / cancel / CSV export
- [x] Advanced order search & filters wired in admin UI
- [x] Performance indexes migration `0026_oms_analytics_perf`
- [x] Unit tests for SLA helpers

### Deferred
- Advanced warehouse allocation (shipping cost / ETA)
- Async bulk job queue
- Wallet ledger for store-credit refunds
- Exchange fulfillment (replacement shipment)
- Payment provider abstraction (Razorpay/Stripe ready)
- Courier/warehouse performance AI

---

## File Structure (9.1)

```
apps/api/src/modules/orders/
├── order-engine/
│   ├── order-lifecycle.ts
│   ├── order-engine.service.ts
│   └── order-engine.types.ts
├── orders.service.ts          (extended)
├── orders.repository.ts       (extended)
├── orders.controller.ts       (admin PATCH + filters)
└── orders.module.ts

database/
├── src/schema/commerce.ts     (order + item columns)
├── src/schema/orders-ext.ts   (timeline columns)
└── drizzle/0023_oms_foundation.sql

apps/admin/app/(dashboard)/orders/
├── page.tsx                   (filters + KPIs)
└── [id]/page.tsx             (timeline + actions)

docs/oms/
├── 01-architecture.md
└── 02-implementation-plan.md
```

---

## Rollback & Compatibility

- New columns are nullable / have defaults — zero downtime
- Existing `pending`/`confirmed`/`shipped`/`delivered`/`cancelled`/`refunded` remain valid
- Checkout API contracts unchanged
- Storefront order detail continues to receive `statusHistory`
