# Document 015 — Domain Emitters, Alerts Channels, Prompts & Partitioning

## Emitters

| Domain | Event | Hook |
|--------|-------|------|
| Checkout | `order.placed`, `order.paid`, `coupon.applied` | `CheckoutService.emitOrderEvents` |
| Shipping | `order.delivered` | `ShippingService.handleWebhook` |
| Returns | `return.requested` | `ReturnsService.create` |
| Refunds | `refund.issued` | `RefundEngineService.processRefund` |
| Search | `search.performed`, `search.clicked` | `SearchAnalyticsService` |
| CMS | `cms.page_viewed`, `blog.viewed`, `banner.clicked` | `CmsAnalyticsService.track` + `getBlog` |

## Alert channels

- Table `analytics_alert_channels` (`email` \| `whatsapp` targets)
- `whatsapp_queue` + customer pref `notification_whatsapp`
- On alert fire → `AlertNotifyService` queues email/WhatsApp; falls back to admin emails

## Prompt library

| Slug |
|------|
| `analytics.insight_executive_summary` |
| `analytics.insight_revenue` |
| `analytics.insight_customer` |
| `analytics.insight_marketing` |
| `analytics.insight_inventory` |

`AiInsightsEngineService` uses `promptSlug` first, then messages fallback, then heuristic.

## Partitioning

- `event_tracking` → `PARTITION BY RANGE (occurred_at)` (migration 0041)
- Composite PK `(id, occurred_at)`
- Idempotency via `analytics_event_idempotency`
- `analytics_ensure_event_partitions_ahead(n)` called from AggregationEngine
- BRIN index on `occurred_at`
