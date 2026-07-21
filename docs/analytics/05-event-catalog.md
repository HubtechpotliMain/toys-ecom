# Document 015 — Event Tracking Catalog

All business events enter Analytics through the **Event Gateway**. Domain modules should call `AnalyticsEventPublisher.emit()` (or the public ingest API for storefront clients).

## Naming

`{domain}.{action}` in snake/dot form, e.g. `product.viewed`, `order.placed`.

## Catalog (v0)

| Event | Source | Purpose |
|-------|--------|---------|
| `customer.registered` | Auth | Acquisition |
| `customer.login` | Auth | Engagement |
| `product.viewed` | Catalog/Web | Funnel + product analytics |
| `category.viewed` | Catalog/Web | Category interest |
| `search.performed` | Search | Search analytics |
| `search.clicked` | Search | Search CTR |
| `cart.item_added` | Cart | Funnel |
| `wishlist.added` | Wishlist | Intent |
| `checkout.started` | Checkout | Funnel |
| `coupon.applied` | Checkout/Marketing | Promo effectiveness |
| `order.placed` | OMS | Sales / revenue |
| `order.paid` | Payments | Revenue recognition |
| `order.delivered` | OMS/Shipping | Fulfillment |
| `return.requested` | OMS | Return rate |
| `refund.issued` | OMS | Refund rate |
| `product.reviewed` | Reviews | Quality signals |
| `banner.clicked` | CMS/Marketing | Creative CTR |
| `campaign.opened` | Marketing | Email/SMS open |
| `campaign.clicked` | Marketing | Campaign CTR |
| `blog.viewed` | CMS | Content performance |
| `cms.page_viewed` | CMS | Page performance |
| `ai.request_completed` | AI | AI cost/latency |
| `inventory.low_stock` | WMS | Inventory risk |

## Payload conventions

| Field | Type | Notes |
|-------|------|-------|
| `eventName` | string | Required, must be in catalog or `custom.*` |
| `userId` | uuid? | From auth when available |
| `sessionId` | string? | Browser/session correlation |
| `anonymousId` | string? | Pre-auth identity |
| `brandId` | uuid? | Multi-brand isolation |
| `sourceModule` | string | `web`, `api`, `orders`, `marketing`, … |
| `idempotencyKey` | string? | Dedupes within 24h window |
| `properties` | object | Domain payload (IDs, amounts, UTM) |
| `occurredAt` | timestamptz | Client or server time |

## Processing

1. Gateway validates name + size limits
2. Persist to `event_tracking`
3. Enqueue `process-event` on BullMQ `analytics`
4. Processor updates funnel counters / KPI deltas / domain daily tables
5. Mark `processed_at`
