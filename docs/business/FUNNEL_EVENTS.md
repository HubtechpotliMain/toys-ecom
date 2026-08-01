# Funnel event names — frozen vocabulary

**Status:** Freeze early — treat as a public analytics contract  
**Rule:** Use these snake_case names for product/commerce funnel events. Do not invent synonyms (`product.viewed` vs `product_viewed`) for the same meaning going forward.

Canonical storefront / product funnel:

| Event | When |
|-------|------|
| `product_viewed` | PDP (or primary product impression) loaded |
| `product_image_changed` | Gallery image / media switched |
| `variant_selected` | Shopper selects a variant |
| `delivery_checked` | Pincode / ETA check attempted |
| `wishlist_added` | Item added to wishlist |
| `wishlist_removed` | Item removed from wishlist |
| `add_to_cart` | Line added to cart |
| `checkout_started` | Checkout flow entered |
| `payment_completed` | Payment succeeds (or COD confirmed) |
| `order_completed` | Order placed / confirmed |
| `review_submitted` | Review published |

## Compatibility note

Existing backend emitters may still use dotted forms (e.g. `product.viewed`, `wishlist.added`, `order.placed`). **New instrumentation and dashboards must use the table above.** Map legacy → canonical in analytics ingest; do not emit both for new client code without an ADR.

| Legacy (examples in codebase) | Canonical |
|-------------------------------|-----------|
| `product.viewed` | `product_viewed` |
| `wishlist.added` | `wishlist_added` |
| `wishlist.removed` | `wishlist_removed` |
| `order.placed` / `product.purchased` | `order_completed` (and keep purchase line detail in payload) |
| `search.performed` | keep as search domain; not renamed here |

## Payload discipline

Every funnel event should carry, when known:

- `productId` / `variantId` / `slug`
- `guestId` or `userId`
- session / request id if available
- monetary fields only when relevant (`value`, `currency`)

Never rename events casually — additive properties only unless ADR supersedes this doc.

## Related

- [NORTH_STAR_METRICS.md](./NORTH_STAR_METRICS.md)
- [ADR-009](../architecture/ADR-009-customer-experience-first.md)
