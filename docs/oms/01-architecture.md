# Enterprise Order Management System — Architecture

**Document:** 009 — OMS Architecture  
**Version:** 1.0  
**Last updated:** July 20, 2026

---

## Executive Summary

Khilona Junction already has a working ecommerce order stack: checkout → Cashfree/COD → inventory reservation → Shiprocket → customer returns. Document 009 elevates this into an **Enterprise OMS** comparable to Shopify Plus / Adobe Commerce, without rewriting checkout or payment flows.

Phase 9.1 (this sprint) delivers the **Order Core**: formal lifecycle engine, immutable timeline, enriched schema, admin list/detail, and checkout/reservation integration through a single transition API.

---

## OMS Philosophy

```
Orders are immutable business records.
Every state transition must be logged.
Nothing should silently change.
Every financial, inventory, and shipment event is traceable.
```

---

## Architecture

```mermaid
flowchart TB
    subgraph clients [Clients]
        Web[Storefront]
        Admin[Admin OMS]
    end

    subgraph api [API]
        Checkout[CheckoutService]
        Engine[OrderEngineService]
        Timeline[OrderTimeline]
        Payments[PaymentsService]
        Shipping[ShippingService]
        InvLock[InventoryLockService]
    end

    subgraph data [Data]
        ORD[(orders)]
        ITEMS[(order_items)]
        HIST[(order_status_history)]
        RSV[(reserved_stock)]
    end

    Web --> Checkout
    Admin --> Engine
    Checkout --> Engine
    Checkout --> InvLock
    Payments --> Checkout
    Shipping --> Engine
    Engine --> Timeline
    Engine --> ORD
    Timeline --> HIST
    InvLock --> RSV
```

---

## Order Lifecycle (Phase 9.1)

| Status | Meaning |
|--------|---------|
| `pending` | Created; payment pending; stock reserved |
| `confirmed` | Payment captured (or COD accepted); stock committed |
| `processing` | Warehouse accepted order |
| `packed` | Packing complete |
| `ready_to_ship` | Label ready / AWB assigned |
| `shipped` | Handed to courier |
| `out_for_delivery` | Last-mile |
| `delivered` | Customer received |
| `completed` | Post-delivery settled |
| `cancelled` | Cancelled before ship |
| `refunded` | Fully refunded |
| `failed` | Payment failed (terminal for payment retry path) |

**Payment status** (orthogonal): `pending` | `authorized` | `captured` | `failed` | `refunded`

**Fulfillment status**: `unfulfilled` | `packed` | `shipped` | `delivered` | `returned`

---

## Order Engine

All status changes go through `OrderEngineService.transition()`:

1. Load order
2. Validate allowed edge in lifecycle graph
3. Apply status / payment / fulfillment patches
4. Insert immutable timeline event
5. Return updated order

Side effects (inventory commit, invoices, notifications) remain in Checkout/Payments/Shipping — the engine owns **state + audit**, not orchestration of every side effect (avoids circular deps and keeps Phase 9.1 focused).

---

## Module Map

| Module | Phase | Status |
|--------|-------|--------|
| Order Engine + Timeline | 9.1 | Implementing |
| Checkout Integration | 9.1 | Implementing |
| Admin Order List/Detail | 9.1 | Implementing |
| Shipment Engine polish | 9.2 | Planned |
| Packaging Queue | 9.2 | Planned |
| Returns Admin Workflow | 9.3 | Planned |
| Refund Engine | 9.3 | Planned |
| Invoice Engine polish | 9.3 | Planned |
| Warehouse Allocation | 9.4 | Planned |
| Analytics / Bulk Ops | 9.4 | Planned |

---

## Data Model Extensions (Phase 9.1)

### `orders`
- `warehouse_id` — allocation (nullable until 9.4 auto-alloc)
- `channel` — `web` | `admin` | `marketplace` (multi-brand ready)
- `tags` — jsonb array
- `cancelled_at`, `completed_at`

### `order_items`
- `warehouse_id`
- `discount_amount`
- `reserved_quantity`, `shipped_quantity`, `returned_quantity`, `refunded_quantity`

### `order_status_history`
- `event_type` — `status_change` | `payment` | `fulfillment` | `note` | `system`
- `actor_type` — `customer` | `admin` | `system` | `webhook`
- `actor_id`
- `payment_status_from` / `payment_status_to`
- `fulfillment_status_from` / `fulfillment_status_to`
- `metadata` jsonb
- `ip_address`

---

## Integration Contract

| Caller | Uses Engine For |
|--------|-----------------|
| Checkout `createPendingOrder` | Record `pending` timeline |
| Checkout `confirmPaidOrder` / COD | Transition → `confirmed` |
| Checkout `handlePaymentFailed` | Transition payment → `failed` |
| Orders `cancelOrder` | Transition → `cancelled` |
| Admin status PATCH | Validated transitions |
| Shipping webhook | Transition → `shipped` / `delivered` |
| Payments refund | Transition → `refunded` |

---

## RBAC

| Permission | Scope |
|------------|-------|
| `orders:read` | List/detail |
| `orders:write` | Create (legacy) / notes |
| `orders:update` | Status transitions |
| `orders:cancel` | Cancel |
| `orders:refund` | Refund (9.3) |
| `orders:return` | Returns (9.3) |
| `orders:ship` | Shipment create (9.2) |
| `orders:invoice` | Invoice ops (9.3) |

---

## Performance

- Indexed: `status`, `payment_status`, `order_number`, `created_at`, `warehouse_id`
- Admin list: joined customer, paginated, filtered
- Timeline: append-only, indexed by `order_id + created_at`
- Heavy jobs (invoice PDF, bulk label) remain BullMQ (existing)

---

## Acceptance Criteria (Phase 9.1)

- [x] Every status change goes through Order Engine
- [x] Timeline records actor + from/to + notes
- [x] Checkout still creates pending + reserves stock
- [x] Payment/COD confirmation still commits stock
- [x] Admin list supports search, status filter, customer fields
- [x] Admin detail shows timeline
- [x] No rewrite of Cashfree / Shiprocket / reservation TTL
