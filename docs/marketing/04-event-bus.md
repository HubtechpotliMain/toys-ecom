# Document 013 — Marketing Event Bus

**Phase:** 13.5 / 13.6 — Event-Driven Architecture

---

## Design Principle

Marketing is **event-driven**, not schedule-first. Customer actions emit events; the Marketing Event Bus routes them to automations, segments, notifications, and analytics.

```
Customer registers
        │
        ▼
Marketing Event Bus (DB + BullMQ)
        │
        ├── Welcome Email (automation step)
        ├── Add to "New Customers" segment
        ├── Start onboarding workflow
        └── Record conversion event
```

---

## Event Types

| Event | Emitter | Actions |
|-------|---------|---------|
| `customer.registered` | AuthService | Welcome workflow, new-customers segment |
| `order.placed` | CheckoutService | returning-customers segment, conversion track |
| `order.delivered` | ShippingService | Review request workflow (configurable) |
| `cart.updated` | CartService | Schedule abandonment check (1h delay) |
| `cart.abandoned` | AutomationEngine | Reminder email workflow |
| `coupon.applied` | CheckoutService | Analytics + conversion |
| `wishlist.updated` | WishlistService | (Phase 13.3+) |
| `product.price_drop` | PricingService | (Phase 13.3+) |
| `product.back_in_stock` | InventoryService | (Phase 13.3+) |
| `customer.birthday` | Cron → Event Bus | Birthday coupon workflow |

---

## Processing Pipeline

1. **Publish** — `MarketingEventBusService.publish()` inserts into `marketing_events` and enqueues BullMQ job
2. **Process** — Worker loads event, runs matching automation workflows from DB
3. **Built-in handlers** — Fallback segment/conversion logic when no workflow configured
4. **Mark processed** — Sets `processed_at` on event row

---

## Cart Abandonment (Event-Triggered, Not Cron-First)

Cart activity emits `cart.updated` and schedules a **delayed BullMQ job** (1 hour). If the cart still has items and no recent order, the job emits `cart.abandoned` — which triggers automation workflows.

This is event-driven: the trigger is cart activity, not a global cron scan.

---

## Components

| Service | Role |
|---------|------|
| `MarketingEventBusService` | Publish, queue, worker registration |
| `MarketingEventPublisher` | Thin facade for cross-module emit |
| `AutomationEngineService` | Workflow matching + step execution |
| `SegmentEngineService` | Dynamic segment membership |
| `ConversionTrackerService` | Conversion events for analytics |
| `MarketingAnalyticsService` | Dashboard, ROI, daily rollup |
| `AbTestEngineService` | Variant assignment + winner detection |
| `MarketingAiEngineService` | AI campaign, segments, offers |

---

## API Endpoints (Phase 13.5 / 13.6)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/admin/marketing/analytics/dashboard` | Event + coupon metrics |
| GET | `/admin/marketing/analytics/roi` | ROI report |
| GET | `/admin/marketing/segments` | List segments |
| GET | `/admin/marketing/automation` | List workflows |
| GET | `/admin/marketing/ab-tests` | List A/B tests |
| POST | `/admin/marketing/ai/campaign` | AI campaign package |
| POST | `/admin/marketing/ai/segments` | AI segment suggestions |
| POST | `/admin/marketing/ai/offers` | AI offer recommendations |
