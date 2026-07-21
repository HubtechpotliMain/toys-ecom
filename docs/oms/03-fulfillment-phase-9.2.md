# OMS Phase 9.2 — Fulfillment & Shipping

**Document:** 009.2 — Fulfillment Architecture  
**Version:** 1.0  
**Last updated:** July 20, 2026

---

## Scope

| Capability | Implementation |
|------------|----------------|
| Warehouse allocation | Score active warehouses by stock coverage, priority, geo match; set `orders.warehouseId` |
| Packing workflow | Packing queue → start → complete checklist → `packed` |
| Shiprocket | Create shipment, assign AWB, generate label, track, webhook |
| Tracking | Persist events + bridge to order timeline |
| Labels / AWB | Store `labelUrl`, `awbCode`, `courierName`; admin actions |

---

## Flow

```
confirmed
  → allocate warehouse
  → processing (start pack)
  → packed (pack complete)
  → create Shiprocket order
  → assign AWB + label
  → ready_to_ship
  → shipped (handover / webhook)
  → out_for_delivery → delivered
```

---

## Allocation Scoring

1. Filter active warehouses
2. For each candidate, compute % of line items with available stock ≥ qty
3. Bonus: default warehouse, higher priority (lower number), city/state match to shipping address
4. Pick highest score; admin override supported

---

## APIs

```
GET  /admin/fulfillment/packing-queue
POST /admin/fulfillment/orders/:id/allocate
POST /admin/fulfillment/orders/:id/pack/start
POST /admin/fulfillment/orders/:id/pack/complete
GET  /admin/fulfillment/orders/:id/packing-slip
POST /admin/shipping/shipments/:orderId
POST /admin/shipping/shipments/:orderId/awb
POST /admin/shipping/shipments/:orderId/label
GET  /admin/shipping/shipments/:orderId
GET  /admin/shipping/shipments/:orderId/tracking
POST /admin/shipping/shipments/:orderId/mark-shipped
```
