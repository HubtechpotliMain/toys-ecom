# packages/db — Indexing

## Existing Indexes

Defined in schema files via Drizzle `index()` and `uniqueIndex()`.

## Hot Query Indexes

| Query | Recommended Index |
|-------|-------------------|
| Product by slug | `UNIQUE(products.slug)` |
| Products by category | `(category_id, is_active)` |
| Orders by user | `(user_id, created_at DESC)` |
| Order by status | `(status, created_at DESC)` |
| Variant by SKU | `UNIQUE(product_variants.sku)` |
| Reviews by product | `(product_id, is_approved)` |
| Cart items by cart | `(cart_id)` |

## Audit Required (Phase 7)

Run `EXPLAIN ANALYZE` on hot queries and add indexes for sequential scans on large tables.

## Rules

- Index foreign keys used in JOINs
- Composite indexes: most selective column first
- Don't over-index write-heavy tables
