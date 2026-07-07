# Document 6 — Soft Delete Strategy

**Khilona Junction Enterprise Database Architecture**  
**Version:** 1.0 · **Phase:** 2

---

## Overview

Soft delete preserves data integrity for orders, analytics, and audit while hiding entities from customer-facing surfaces.

---

## Standard Columns

| Column | Type | Description |
|--------|------|-------------|
| deleted_at | TIMESTAMPTZ NULL | NULL = active; timestamp = deleted |
| deleted_by | UUID FK → admins NULL | Who performed delete (admin actions) |

Customer self-service "delete account" sets `deleted_at` on user and triggers anonymization (see [10-security-strategy.md](10-security-strategy.md)).

---

## Tables WITH Soft Delete

| Domain | Tables |
|--------|--------|
| Catalog | products, categories, subcategories, brands, collections, tags |
| Customers | users |
| Marketing | coupons, campaigns, banners |
| CMS | blogs, pages, faqs, homepage_sections |
| Reviews | reviews (moderation hide uses is_approved; delete is soft) |

---

## Tables WITHOUT Soft Delete

| Domain | Tables | Reason |
|--------|--------|--------|
| Orders | orders, order_items, payments | Legal retention — never soft delete |
| Audit | audit_logs, entity_changes, order_status_history | Append-only |
| Inventory | stock_movements | Immutable ledger |
| Analytics | event_tracking | Append-only |
| Auth tokens | refresh_tokens, otp_records | Hard delete on expiry |
| AI cache | ai_cache | Hard delete on TTL |

---

## Query Patterns

### Default (Active Only)

```sql
SELECT * FROM products
WHERE deleted_at IS NULL
  AND is_active = true;
```

### Admin (Include Deleted)

```sql
SELECT * FROM products
WHERE deleted_at IS NOT NULL OR deleted_at IS NULL;
-- Filter param: ?include_deleted=true
```

### ORM Pattern (Drizzle)

Global filter in repository layer. Never scatter `deleted_at` checks in controllers.

---

## Partial Unique Indexes

Allow slug/email reuse after soft delete:

```sql
CREATE UNIQUE INDEX uq_products_slug
  ON products (slug)
  WHERE deleted_at IS NULL;
```

Without partial index, soft-deleted slug blocks new product with same slug.

---

## Restore Process

1. Admin clicks "Restore" in admin panel
2. API sets `deleted_at = NULL`, `deleted_by = NULL`
3. Re-validate unique constraints (slug conflict check)
4. Re-index in Meilisearch via BullMQ job
5. Add sitemap_queue entry
6. Audit log: `action = 'restore'`

**Conflict:** If slug taken by new entity, admin must rename before restore.

---

## Permanent Delete

| Trigger | Action |
|---------|--------|
| Soft-deleted > 90 days | Scheduled job reviews eligible entities |
| Admin explicit purge | Requires super_admin permission |
| GDPR erasure | Anonymize instead of delete for order-linked users |

### Eligible for Hard Delete

- Draft products never published
- CMS drafts
- Spam reviews
- Expired AI cache entries

### Never Hard Delete

- Orders, payments, invoices
- Audit logs
- Stock movement history

---

## Archive Strategy

Before hard delete of old soft-deleted catalog items:

1. Export row to `archive.products` (same schema, read-only schema)
2. Hard delete from primary table
3. Order references remain via order_items snapshot (no FK to live product)

---

## Query Optimization

| Technique | Detail |
|-----------|--------|
| Partial indexes | `WHERE deleted_at IS NULL` on all list queries |
| Avoid OR | Don't query `deleted_at IS NULL OR id = :id` — use separate queries |
| Count queries | `COUNT(*) FILTER (WHERE deleted_at IS NULL)` |
| Joins | Filter soft delete on joined table in JOIN condition |

---

## Cascade Behavior

Soft deleting a product:

- Does NOT soft delete order_items (immutable)
- Does NOT soft delete reviews (orphan reviews hidden on PDP via product check)
- SHOULD soft delete or hide product_variants (application rule)
- Removes from Meilisearch index
- Sets `is_active = false`

---

## Related Documents

- [04 — Constraints](04-constraints.md)
- [07 — Audit System](07-audit-system.md)
- [10 — Security Strategy](10-security-strategy.md)
