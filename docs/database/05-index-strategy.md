# Document 5 — Index Strategy

**Khilona Junction Enterprise Database Architecture**  
**Version:** 1.0 · **Phase:** 2

---

## Index Design Principles

1. Index for **proven query patterns**, not every column
2. Partial indexes for filtered queries (`WHERE deleted_at IS NULL`)
3. Composite indexes: equality columns first, range columns last
4. Covering indexes only when EXPLAIN shows heap fetches > 10%
5. Monitor unused indexes quarterly; drop if 0 scans in 30 days

---

## Catalog Indexes

### products

| Index | Type | Columns | Query | Est. Improvement |
|-------|------|---------|-------|------------------|
| PK | B-tree | id | PK lookup | — |
| uq_products_slug | UNIQUE partial | slug WHERE deleted_at IS NULL | PDP by slug | 50ms → <2ms |
| idx_products_category_active | B-tree | category_id, is_active | PLP filter | 200ms → <20ms |
| idx_products_brand | B-tree | brand_id | Brand page | 100ms → <15ms |
| idx_products_featured | B-tree | is_featured WHERE is_active | Homepage | 80ms → <10ms |
| idx_products_published | B-tree | published_at DESC | New arrivals | 100ms → <15ms |
| idx_products_search | GIN | to_tsvector(name \|\| description) | Admin search fallback | Optional |

### product_variants

| Index | Columns | Query |
|-------|---------|-------|
| uq_variant_sku | sku | Inventory lookup |
| idx_variants_product | product_id | PDP variants |

### categories · brands · collections

| Index | Columns | Query |
|-------|---------|-------|
| uq_*_slug | slug partial | URL routing |
| idx_categories_parent | parent_id | Tree navigation |

### collection_products

| idx_collection_sort | collection_id, sort_order | Collection PLP |

---

## Commerce Indexes

### orders (critical at scale)

| Index | Type | Columns | Query | Est. Improvement |
|-------|------|---------|-------|------------------|
| uq_order_number | UNIQUE | order_number | Customer lookup | <2ms |
| idx_orders_user_created | B-tree | user_id, created_at DESC | Order history | 500ms → <30ms |
| idx_orders_status_created | B-tree | status, created_at DESC | Admin queue | 300ms → <25ms |
| idx_orders_created | B-tree | created_at DESC | Reports | Partition-friendly |

**At 1M+ orders:** PARTITION BY RANGE (created_at) monthly. Indexes per partition.

### order_items

| idx_order_items_order | order_id | Order detail |
| idx_order_items_variant | variant_id | Sales by SKU report |

### carts · cart_items

| idx_carts_user | user_id | User cart |
| idx_carts_guest | guest_id | Guest cart |
| uq_cart_variant | cart_id, variant_id | Duplicate prevention |

### payments

| idx_payments_order | order_id | Payment lookup |
| idx_payments_provider_id | provider_payment_id | Webhook idempotency |

---

## Customer Indexes

### users

| uq_users_email | email partial | Login |
| idx_users_phone | phone | OTP login |
| idx_users_status | status | Admin list |

### customer_addresses

| idx_addresses_user | user_id | Checkout address picker |

### sessions · refresh_tokens

| idx_sessions_user | user_id | Session list |
| idx_refresh_tokens_expires | expires_at | Cleanup job |

---

## Inventory Indexes

### inventory

| uq_inventory_variant | variant_id | Stock lookup (hot path) |
| idx_inventory_low_stock | quantity, low_stock_threshold | Alert query |

### stock_movements

| idx_movements_variant_created | variant_id, created_at DESC | History |
| idx_movements_reference | reference_type, reference_id | Audit trail |

---

## Review Indexes

### reviews

| idx_reviews_product_approved | product_id, is_approved | PDP reviews |
| idx_reviews_user | user_id | User's reviews |
| idx_reviews_pending | is_approved WHERE NOT is_approved | Moderation queue |

---

## AI Indexes

### ai_generated_content

| idx_ai_content_entity | entity_type, entity_id, content_type | Fetch approved content |
| idx_ai_content_status | status, created_at | Admin review queue |

### ai_search_logs

| idx_ai_search_created | created_at | Partition + retention |
| idx_ai_search_user | user_id, created_at | User query history |

### ai_cache

| uq_ai_cache_key | cache_key | Cache hit |
| idx_ai_cache_expires | expires_at | TTL cleanup |

---

## Analytics Indexes

### event_tracking

| idx_events_occurred | occurred_at | Time-range queries (partition key) |
| idx_events_name_occurred | event_name, occurred_at | Funnel analysis |
| idx_events_user | user_id, occurred_at | User journey |
| idx_events_session | session_id | Session replay |

**GIN on properties:** Only if querying JSONB keys frequently.

```sql
CREATE INDEX idx_events_properties ON event_tracking USING GIN (properties jsonb_path_ops);
```

---

## SEO Indexes

### seo_metadata

| uq_seo_entity | entity_type, entity_id | One SEO record per entity |

### seo_redirects

| uq_redirect_from | from_path | Redirect lookup at edge |

### sitemap_queue

| idx_sitemap_pending | processed_at WHERE processed_at IS NULL | Worker queue |

---

## System Indexes

### audit_logs

| idx_audit_entity | entity_type, entity_id, created_at | Entity history |
| idx_audit_admin | admin_id, created_at | Admin activity |
| idx_audit_created | created_at | Retention/archive |

### background_jobs

| idx_jobs_status_scheduled | status, scheduled_at WHERE status = 'pending' | Worker pickup |

### settings · feature_flags

| uq_settings_key | key | Settings lookup |

---

## Partial Index Patterns

```sql
-- Active products only (most queries)
CREATE INDEX idx_products_active_created
  ON products (created_at DESC)
  WHERE deleted_at IS NULL AND is_active = true;

-- Pending moderation
CREATE INDEX idx_reviews_pending
  ON reviews (created_at)
  WHERE is_approved = false AND deleted_at IS NULL;

-- Unprocessed sitemap entries
CREATE INDEX idx_sitemap_queue_pending
  ON sitemap_queue (created_at)
  WHERE processed_at IS NULL;
```

---

## Covering Index Candidates

Evaluate with EXPLAIN (ANALYZE, BUFFERS) before adding:

| Index | Includes | Query |
|-------|----------|-------|
| idx_products_plp_covering | category_id, is_active INCLUDE (name, slug, base_price, compare_at_price) | PLP card data |

**Trade-off:** Larger index, slower writes. Add only if PLP is proven bottleneck.

---

## Index Maintenance

| Task | Frequency |
|------|-----------|
| ANALYZE | After bulk imports; auto via autovacuum |
| REINDEX CONCURRENTLY | If bloat > 30% |
| Unused index review | Quarterly |
| pg_stat_user_indexes monitoring | Continuous |

---

## Related Documents

- [09 — Performance Strategy](09-performance-strategy.md)
- [03 — Complete Schema](03-complete-schema.md)
