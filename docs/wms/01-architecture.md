# Enterprise Inventory & Warehouse Management System — Architecture

**Document:** 008 — WMS Architecture  
**Version:** 1.0  
**Last updated:** July 20, 2026

---

## Executive Summary

Khilona Junction operates a modular monolith (NestJS + PostgreSQL + Redis). Inventory today is an **e-commerce reservation subsystem**: single-row-per-variant stock with reserve/commit/release tied to checkout. The database already anticipates multi-warehouse (`warehouses`, `inventory_locations`, `purchase_entries`) but ~70% of inventory tables have no application layer.

This document defines the **Enterprise WMS** layered on existing architecture without breaking checkout, cart, or catalog flows.

---

## Core Philosophy

```
Products never directly own stock.
Stock belongs to warehouses.
Products reserve stock.
Orders consume stock.
Returns restore stock.
Every movement is traceable.
Every change creates an audit log.
Nothing is deleted. Everything is versioned.
```

---

## Architecture Layers

```mermaid
flowchart TB
    subgraph ui [Admin UI — apps/admin]
        Dashboard[WMS Dashboard]
        WH[Warehouses]
        Stock[Stock Explorer]
        PO[Purchase Orders]
        Transfer[Transfers]
        Adjust[Adjustments]
    end

    subgraph api [API — apps/api]
        WMS[WmsModule]
        SM[StockMovementService]
        WHM[WarehouseModule]
        INV[InventoryModule]
        RES[ReservationEngine]
        AI[AI Inventory Service]
    end

    subgraph data [Data Layer]
        WS[(warehouse_stock\ninventory_locations)]
        AGG[(inventory aggregate)]
        MOV[(stock_history)]
        WH_T[(warehouses)]
        PO_T[(purchase_orders)]
        SUP[(suppliers)]
    end

    subgraph infra [Infrastructure]
        Redis[(Redis Cache)]
        Queue[BullMQ Jobs]
        Search[Meilisearch]
    end

    ui --> api
    WMS --> SM
    INV --> SM
    RES --> SM
    SM --> WS
    SM --> AGG
    SM --> MOV
    WHM --> WH_T
    api --> Redis
    api --> Queue
```

---

## Module Structure

| Module | Responsibility | Status |
|--------|---------------|--------|
| **Inventory** | Aggregate stock reads, storefront availability | Existing — enhanced |
| **Warehouse** | CRUD, zones, locations, types, priority | Phase 1 |
| **Stock** | Per-warehouse stock buckets, sync to aggregate | Phase 1 |
| **StockMovement** | Single entry point for all quantity changes | Phase 1 |
| **Reservation** | Order/cart TTL reservations | Existing — enhanced |
| **Transfer** | Inter-warehouse transfer workflow | Phase 2 |
| **Purchase** | PO lifecycle, receiving, partial receive | Phase 2 |
| **Supplier** | Supplier master, ratings, lead time | Phase 2 |
| **Barcode** | Multi-barcode, scan lookup | Phase 3 |
| **Adjustment** | Reason-coded manual adjustments | Phase 1 |
| **Audit** | Movement + entity change trail | Phase 1 |
| **Analytics** | Dashboard KPIs, turnover, dead stock | Phase 3 |
| **Forecast** | Demand prediction, reorder suggestions | Phase 4 |
| **AI Inventory** | Reusable prediction service | Phase 4 |
| **Bundle/Kit** | Composite product stock calculation | Phase 3 |

---

## Data Model

### Stock Ownership Model

```
warehouse (1) ──< warehouse_stock (inventory_locations) >── (1) product_variant
     │
     └──< warehouse_location (zone/rack/shelf/bin)
```

- **`inventory_locations`** (warehouse stock): source of truth per warehouse × variant.
- **`inventory`** (aggregate): materialized sum for fast storefront reads; synced by `StockMovementService`.
- **`stock_history`**: immutable movement log for every change.

### Stock Buckets (per warehouse × variant)

| Bucket | Column | Description |
|--------|--------|-------------|
| Available | `quantity` | Sellable on-hand |
| Reserved | `reserved_quantity` | Held for orders/carts |
| Incoming | `incoming_quantity` | On PO, not received |
| Damaged | `damaged_quantity` | QC failed / damaged |
| Returned | `returned_quantity` | Returns pending QC |
| Blocked | `blocked_quantity` | Quality hold |
| Transit | `transit_quantity` | In inter-warehouse transfer |

**Available to sell** = `quantity - reserved_quantity` (same formula as today at aggregate level).

### Warehouse Entity

Extended fields: manager, phone, email, working hours, type (retail/fulfillment/returns/dark_store/distribution_center), priority, geo fields (country/state/city/pincode), status.

### Location Hierarchy

```
Warehouse → Zone → Rack → Shelf → Bin (location_code)
```

Stock can optionally pin to a `warehouse_location` for pick-path optimization.

---

## Stock Movement Engine

All quantity changes flow through `StockMovementService.execute()`:

1. Begin DB transaction
2. Lock warehouse stock row (optimistic `version` check)
3. Validate bucket transition rules
4. Apply delta to warehouse stock
5. Insert `stock_history` record (user, IP, old/new values, reason)
6. Recompute and sync aggregate `inventory` row
7. Evaluate low-stock alert threshold
8. Commit transaction

**Never** update `inventory.quantity` directly outside this service.

### Movement Types

| Type | Effect |
|------|--------|
| `receive` | +available (from PO) |
| `reserve` | +reserved (checkout) |
| `release` | -reserved (cancel/TTL) |
| `ship` | -available, -reserved (fulfillment) |
| `return` | +returned or +available (after QC) |
| `transfer_out` | -available, +transit |
| `transfer_in` | +available, -transit |
| `damage` | -available, +damaged |
| `adjustment` | ±available (reason required) |
| `audit_correction` | ±any bucket (audit workflow) |

---

## Reservation Flow (unchanged contract)

```
Customer places order → reserve (default warehouse)
Payment success       → commit (ship movement)
Payment failed        → release reservation
TTL expired           → release reservation (BullMQ/cron)
```

Multi-warehouse allocation (Phase 2): nearest warehouse with stock, fallback chain by priority.

---

## Returns Flow (Phase 2)

```
Return received → returned_quantity++
QC pass         → return movement → available++
QC fail         → damage movement → damaged++
Repair          → blocked → available after repair
Discard         → adjustment (reason: discard)
```

---

## Performance Strategy

| Target | Approach |
|--------|----------|
| Search <100ms | Meilisearch index on SKU/barcode; Redis cache for hot SKUs |
| Dashboard <500ms | Materialized KPI queries; Redis 60s TTL |
| 10K concurrent | Connection pooling, row-level locking, batch reads |
| Heavy jobs | BullMQ: import, export, alert dispatch, AI forecast |

### Indexes

- `(warehouse_id, variant_id)` unique on warehouse stock
- `(variant_id, created_at DESC)` on stock_history
- `(warehouse_id, status)` on transfers/POs
- Full-text on supplier name, location code

---

## Security & RBAC

| Permission | Scope |
|------------|-------|
| `inventory:read` | View stock, history |
| `inventory:write` | Adjustments |
| `warehouse:read` | View warehouses |
| `warehouse:write` | Manage warehouses |
| `wms:purchase:read/write` | PO management |
| `wms:transfer:read/write` | Transfers |
| `wms:transfer:approve` | Transfer approval |
| `wms:adjust:approve` | Large adjustments |
| `wms:import/export` | Bulk operations |

Warehouse-scoped permissions (Phase 3): admin assigned to specific warehouses.

---

## AI Inventory Service (Phase 4)

Reusable service at `apps/api/src/modules/wms/ai-inventory/`:

- Input: historical sales, seasonality, stock levels, lead times
- Output: reorder date, suggested PO qty, dead stock flags, warehouse rebalance
- OpenAI + structured JSON; results cached in Redis; audit logged

---

## Integration Points

| Consumer | Integration |
|----------|-------------|
| Checkout | `InventoryLockService` → `StockMovementService` |
| Cart | `getStockBatch` (aggregate) |
| PLM | Auto-provision warehouse stock on variant create |
| Returns | Restock via movement engine |
| Analytics | KPI queries on warehouse stock + history |
| Notifications | Low-stock alert queue |

---

## Migration Strategy

1. **Phase 1 (Foundation):** Schema extension, movement engine, warehouse CRUD, fix admin inventory, optimistic locking
2. **Phase 2 (Inbound/Transfer):** Suppliers, PO workflow, receiving, inter-warehouse transfers
3. **Phase 3 (Operations):** Barcodes, bundles/kits, bulk import/export, dashboard analytics
4. **Phase 4 (Intelligence):** AI forecast, seasonal demand, warehouse optimization

Existing checkout code continues using aggregate `inventory` table; movement engine keeps it in sync.

---

## Acceptance Criteria Mapping

| Criterion | Implementation |
|-----------|---------------|
| Never inconsistent | Transactional movement engine + version locking |
| Every movement traceable | `stock_history` + audit columns |
| Multi-warehouse seamless | Warehouse stock per location, aggregate sync |
| Reservations prevent overselling | Reserve before payment; TTL release |
| 5K products / 100K customers / 10K concurrent | Indexed queries, Redis cache, connection pool, pagination |
