# WMS Implementation Plan

**Document:** 008 — Implementation Plan  
**Version:** 1.0  
**Last updated:** July 20, 2026

---

## Current State Assessment

| Area | Maturity | Notes |
|------|----------|-------|
| DB schema (basic) | 70% | Warehouses, locations, PO tables exist |
| DB schema (enterprise) | 15% | Missing suppliers, transfers, batches, bundles |
| Reservation engine | 80% | Works; needs transactions + version locking |
| Stock movement | 40% | Direct updates; no unified engine |
| Warehouse API | 0% | Schema + seed only |
| Admin UI | 20% | Basic list; API shape mismatch |
| AI / Forecast | 0% | Planned Phase 4 |

---

## Phase 1 — Foundation (Current Sprint)

**Goal:** Transaction-safe movement engine, warehouse management, fixed admin inventory.

### Database
- [x] Extend `warehouses` with enterprise fields
- [x] Extend `inventory_locations` with stock buckets + thresholds
- [x] Add `warehouse_locations` (zone/rack/shelf/bin)
- [x] Add `suppliers`, `stock_transfers`, `stock_transfer_items`
- [x] Add `stock_batches`, `product_barcodes`, `product_bundles`, `product_kits`
- [x] Extend `stock_history` with audit fields
- [x] Migration `0022_wms_foundation.sql`

### API
- [x] `StockMovementService` — unified movement engine
- [x] `WarehouseModule` — CRUD + list locations
- [x] Enhanced `InventoryService` — enriched list, pagination, search
- [x] Optimistic locking on stock updates
- [x] Transactional batch reservation
- [x] WMS permissions in seed

### Admin UI
- [x] Fix inventory list (SKU, product name, variantId for adjust)
- [x] Warehouses admin page
- [x] WMS navigation group

### Tests
- [x] Stock movement unit tests
- [x] Reservation concurrency tests

---

## Phase 2 — Inbound & Transfer

**Goal:** Full purchase order lifecycle and inter-warehouse transfers.

### Database
- Extend `purchase_entries` → full PO workflow (supplier FK, expected delivery, approval states)
- Transfer status machine tables

### API
- `SupplierModule` — CRUD, products, rating
- `PurchaseModule` — create/approve/receive/cancel PO
- `TransferModule` — request → approve → ship → receive
- Returns restock integration

### Admin UI
- Purchase order management
- Transfer management
- Receiving workflow

### Jobs
- Low-stock alert dispatch (email/WhatsApp ready)
- PO overdue reminders

---

## Phase 3 — Operations & Analytics

**Goal:** Barcode, bundles, bulk ops, enterprise dashboard.

### API
- `BarcodeModule` — scan lookup, generator
- `BundleModule` — auto stock calculation
- Bulk import/export with preview + rollback
- `WmsDashboardService` — KPI aggregation

### Admin UI
- Inventory dashboard (charts, alerts, warehouse utilization)
- Bulk import/export UI
- Virtualized stock tables
- Warehouse map visualization

### Search
- Meilisearch index: SKU, barcode, location, supplier

---

## Phase 4 — Intelligence

**Goal:** AI-driven inventory optimization.

### API
- `AiInventoryService` — predictions, reorder suggestions
- Forecast models (seasonal, festival demand)
- Warehouse optimization recommendations

### Jobs
- Nightly forecast computation
- Dead stock identification

---

## File Structure (Target)

```
apps/api/src/modules/wms/
├── wms.module.ts
├── stock-movement/
│   ├── stock-movement.service.ts
│   ├── stock-movement.types.ts
│   └── __tests__/stock-movement.service.test.ts
├── warehouse/
│   ├── warehouse.controller.ts
│   ├── warehouse.service.ts
│   ├── warehouse.repository.ts
│   └── dto/
├── supplier/          (Phase 2)
├── purchase/          (Phase 2)
├── transfer/          (Phase 2)
├── barcode/           (Phase 3)
├── dashboard/         (Phase 3)
└── ai-inventory/      (Phase 4)

database/src/schema/
├── inventory.ts       (existing + warehouse extensions)
└── wms.ts             (new enterprise tables)

apps/admin/app/(dashboard)/
├── inventory/
├── warehouses/
├── wms/               (Phase 2+)
│   ├── purchase-orders/
│   ├── transfers/
│   └── dashboard/
```

---

## API Endpoints (Full Target)

### Phase 1 (Implemented)
```
GET    /admin/warehouses
POST   /admin/warehouses
GET    /admin/warehouses/:id
PATCH  /admin/warehouses/:id
GET    /admin/warehouses/:id/locations
POST   /admin/warehouses/:id/locations
GET    /admin/inventory?q=&warehouseId=&page=&limit=
GET    /admin/inventory/:variantId
GET    /admin/inventory/:variantId/history
PATCH  /admin/inventory/:variantId
GET    /admin/inventory/dashboard/summary
```

### Phase 2
```
/admin/suppliers/*
/admin/purchase-orders/*
/admin/transfers/*
```

### Phase 3
```
/admin/inventory/import
/admin/inventory/export
/admin/barcodes/*
/admin/bundles/*
```

### Phase 4
```
/admin/wms/ai/forecast
/admin/wms/ai/reorder-suggestions
```

---

## Rollout & Backward Compatibility

1. Migration adds columns with defaults — zero downtime
2. Existing `inventory` rows remain valid; seed syncs `inventory_locations`
3. Checkout uses aggregate table (unchanged API contract)
4. Movement engine writes both warehouse stock + aggregate
5. Feature flags for multi-warehouse allocation (Phase 2)

---

## Definition of Done (Per Phase)

- [ ] All migrations applied and reversible
- [ ] API documented in Swagger
- [ ] RBAC permissions seeded
- [ ] Admin UI functional
- [ ] Unit + integration tests passing
- [ ] No direct quantity updates outside movement engine
- [ ] Audit log on every change
