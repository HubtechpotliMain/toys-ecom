# Document 2 — Complete ER Diagram

**Khilona Junction Enterprise Database Architecture**  
**Version:** 1.0 · **Phase:** 2

---

## Domain Overview

```mermaid
erDiagram
    CATALOG ||--o{ PRODUCTS : contains
    CATALOG ||--o{ CATEGORIES : organizes
    PRODUCTS ||--o{ PRODUCT_VARIANTS : has
    PRODUCTS ||--o{ PRODUCT_IMAGES : has
    CUSTOMERS ||--o{ ORDERS : places
    ORDERS ||--o{ ORDER_ITEMS : contains
    ORDERS ||--o| PAYMENTS : has
    ORDERS ||--o| SHIPMENTS : has
    CUSTOMERS ||--o{ CARTS : owns
    INVENTORY ||--|| PRODUCT_VARIANTS : tracks
    REVIEWS }o--|| PRODUCTS : rates
    AI_CONTENT }o--|| PRODUCTS : generates
```

---

## Module Relationship Map

| Module A | Relationship | Module B | Bridge Table |
|----------|--------------|----------|----------------|
| Category | 1:N | Subcategory | — |
| Category | 1:N | Product | — |
| Brand | 1:N | Product | — |
| Product | 1:N | ProductVariant | — |
| Product | 1:N | ProductImage | — |
| Product | M:N | Collection | `collection_products` |
| Product | M:N | Tag | `product_tags` |
| Product | M:N | Attribute | `product_attribute_values` |
| Attribute | 1:N | AttributeValue | — |
| User | 1:N | CustomerAddress | — |
| User | 1:1 | Wishlist | — |
| User | 1:N | Cart | — |
| Cart | 1:N | CartItem | — |
| User | 1:N | Order | — |
| Order | 1:N | OrderItem | — |
| Order | 1:N | OrderStatusHistory | — |
| Order | 1:1 | Payment | — |
| Order | 1:N | Refund | — |
| Order | 1:1 | Shipment | — |
| Shipment | 1:N | TrackingEvent | — |
| Order | 1:N | Return | — |
| Return | 1:N | ReturnItem | — |
| ProductVariant | 1:1 | Inventory | — |
| Warehouse | 1:N | InventoryLocation | — |
| Role | M:N | Permission | `role_permissions` |
| Admin | M:N | AdminRole | `admin_role_assignments` |
| Product | 1:N | Review | — |
| Review | 1:N | ReviewImage | — |
| Coupon | 1:N | CouponUsage | — |
| User | 1:N | LoyaltyPoints | — |
| Product | 1:N | AiGeneratedContent | — |
| Entity | 1:N | EntityVersion | — |
| Entity | 1:N | AuditLog | — |

---

## Catalog Domain

```mermaid
erDiagram
    categories ||--o{ subcategories : has
    categories ||--o{ products : contains
    subcategories ||--o{ products : contains
    brands ||--o{ products : manufactures
    products ||--o{ product_variants : has
    products ||--o{ product_images : has
    products ||--o{ product_videos : has
    products ||--o{ product_documents : has
    products ||--o{ product_specifications : has
    products ||--o{ product_attribute_values : has
    attributes ||--o{ attribute_values : has
    attribute_values ||--o{ product_attribute_values : used_in
    collections ||--o{ collection_products : contains
    products ||--o{ collection_products : in
    tags ||--o{ product_tags : tagged
    products ||--o{ product_tags : has
```

### Relationship Rules — Catalog

| Parent | Child | Cardinality | ON DELETE |
|--------|-------|-------------|-----------|
| categories | subcategories | 1:N | RESTRICT (reassign first) |
| categories | products | 1:N | RESTRICT |
| brands | products | 1:N | SET NULL |
| products | product_variants | 1:N | CASCADE |
| products | product_images | 1:N | CASCADE |
| products | collection_products | M:N | CASCADE |
| attributes | attribute_values | 1:N | RESTRICT |

---

## Customer & Auth Domain

```mermaid
erDiagram
    roles ||--o{ users : assigned
    roles ||--o{ role_permissions : has
    permissions ||--o{ role_permissions : in
    users ||--o{ refresh_tokens : has
    users ||--o{ sessions : has
    users ||--o{ login_history : generates
    users ||--o{ otp_records : receives
    users ||--o{ customer_addresses : has
    users ||--o{ customer_preferences : has
    users ||--o{ customer_activity : tracks
    users ||--o{ saved_payment_methods : stores
    admin_roles ||--o{ admin_role_permissions : has
    admins ||--o{ admin_sessions : has
    admins ||--o{ admin_role_assignments : has
```

### Relationship Rules — Auth

| Parent | Child | Cardinality | ON DELETE |
|--------|-------|-------------|-----------|
| users | refresh_tokens | 1:N | CASCADE |
| users | sessions | 1:N | CASCADE |
| users | customer_addresses | 1:N | CASCADE |
| roles | users | 1:N | RESTRICT |
| admins | admin_sessions | 1:N | CASCADE |

**Note:** `users` serves as customers. No separate `customers` table — user record with role `customer`. B2B `customer_profiles` extension table for institutional buyers (future).

---

## Commerce Domain

```mermaid
erDiagram
    users ||--o{ carts : owns
    carts ||--o{ cart_items : contains
    product_variants ||--o{ cart_items : referenced
    users ||--|| wishlists : has
    wishlists ||--o{ wishlist_items : contains
    users ||--o{ orders : places
    orders ||--o{ order_items : contains
    orders ||--o{ order_status_history : tracks
    orders ||--o| payments : paid_by
    orders ||--o{ refunds : may_have
    orders ||--o| shipments : shipped_via
    orders ||--o{ invoices : generates
    shipments ||--o{ tracking_events : has
    orders ||--o{ returns : may_have
    returns ||--o{ return_items : contains
```

### Relationship Rules — Orders

| Rule | Detail |
|------|--------|
| Order immutability | `order_items` snapshot price at purchase; never UPDATE line items post-payment |
| Payment | 1:1 primary payment per order; partial refunds via `refunds` |
| Status history | Append-only; never delete |
| Cart merge | Guest cart `guest_id` merged to `user_id` on login |

---

## Inventory Domain

```mermaid
erDiagram
    warehouses ||--o{ inventory_locations : has
    product_variants ||--o{ inventory_locations : stocked_at
    product_variants ||--|| inventory : default_stock
    product_variants ||--o{ stock_movements : history
    product_variants ||--o{ reserved_stock : holds
    purchase_entries ||--o{ purchase_entry_items : contains
    product_variants ||--o{ low_stock_alerts : triggers
```

### Multi-Warehouse (Future-Ready)

Launch: single default warehouse (`warehouses.is_default = true`).  
Scale: `inventory_locations` per warehouse per variant.

---

## Marketing Domain

```mermaid
erDiagram
    coupons ||--o{ coupon_usage : redeemed
    promotions ||--o{ promotion_products : applies_to
    gift_cards ||--o{ gift_card_transactions : history
    users ||--o{ loyalty_points : earns
    users ||--o{ referral_codes : shares
    campaigns ||--o{ banners : displays
```

---

## AI Domain

```mermaid
erDiagram
    products ||--o{ ai_generated_content : has
    products ||--o{ ai_product_descriptions : versions
    products ||--o{ ai_seo_history : versions
    users ||--o{ ai_search_logs : queries
    products ||--o{ ai_recommendations : suggested_in
    ai_prompt_history ||--o{ ai_generated_content : produces
    products ||--o{ ai_embeddings_metadata : indexed
```

---

## Analytics Domain

```mermaid
erDiagram
    products ||--o{ product_analytics_daily : aggregated
    users ||--o{ customer_analytics : profile
    orders ||--o{ order_analytics : metrics
    event_tracking ||--|| users : optional
    event_tracking ||--|| products : optional
```

**Note:** `event_tracking` is append-only high-volume table; partition by month.

---

## CMS & SEO Domain

```mermaid
erDiagram
    pages ||--o{ page_versions : versioned
    blogs ||--o{ blog_versions : versioned
    products ||--o| seo_metadata : has
    seo_redirects ||--|| products : optional
    sitemap_queue ||--|| products : regenerates
```

---

## System Domain

```mermaid
erDiagram
    admins ||--o{ audit_logs : performs
    admins ||--o{ entity_changes : records
    background_jobs ||--|| admins : triggered_by
    settings ||--|| feature_flags : configures
```

---

## Inheritance & Lookup Patterns

### Lookup Tables (Static Reference)

| Table | Values |
|-------|--------|
| `order_statuses` | pending, confirmed, processing, shipped, delivered, cancelled, refunded |
| `payment_statuses` | pending, success, failed, refunded |
| `return_reasons` | defective, wrong_item, changed_mind, etc. |
| `stock_movement_types` | purchase, sale, return, adjustment, reserved, released |

**Pattern:** VARCHAR with CHECK constraint OR reference lookup table. Use lookup tables when labels/metadata needed.

### Single Table Inheritance (Avoid)

Do not use STI for products. Use `product_type` column only if genuinely different fulfillment (physical vs digital gift card).

### Bridge Tables (M:N)

| Bridge | Left | Right | Extra Columns |
|--------|------|-------|---------------|
| `collection_products` | collections | products | sort_order |
| `product_tags` | products | tags | — |
| `product_attribute_values` | products | attribute_values | — |
| `promotion_products` | promotions | products | discount_override |
| `role_permissions` | roles | permissions | — |

---

## Delete Rules Summary

| Scenario | Rule |
|----------|------|
| Product deleted (soft) | Keep order_items references intact |
| Variant deleted | RESTRICT if in active orders; soft delete otherwise |
| User deleted (GDPR) | Anonymize PII; retain order financial records |
| Category deleted | RESTRICT if products exist |
| Child media (images) | CASCADE on product hard delete |
| Audit logs | NEVER DELETE (archive only) |
| Order records | NEVER DELETE (archive partition) |

---

## Update Rules

| Entity | Updatable Fields | Immutable Fields |
|--------|------------------|------------------|
| products | name, description, price, status | `id`, `created_at` |
| order_items | — | ALL (snapshot) |
| payments | status only | amount, order_id |
| audit_logs | — | ALL |
| entity_versions | — | ALL (append new version) |

---

## Related Documents

- [03 — Complete Schema](03-complete-schema.md)
- [04 — Constraints](04-constraints.md)
- [06 — Soft Delete](06-soft-delete.md)
