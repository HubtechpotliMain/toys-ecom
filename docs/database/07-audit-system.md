# Document 7 — Audit System

**Khilona Junction Enterprise Database Architecture**  
**Version:** 1.0 · **Phase:** 2

---

## Overview

Two-layer audit: **row-level attribution** (`created_by`, `updated_by`) and **append-only event log** (`audit_logs`, `entity_changes`).

---

## Row-Level Attribution

| Column | Type | Tables |
|--------|------|--------|
| created_by | UUID FK → admins | products, categories, orders (admin-created), coupons |
| updated_by | UUID FK → admins | Same mutable admin entities |
| deleted_by | UUID FK → admins | Soft-deleted entities |

Set automatically in API service layer from JWT admin context. Never client-supplied.

---

## audit_logs Table

Append-only. Never UPDATE or DELETE.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID PK | |
| admin_id | UUID FK nullable | System actions null |
| action | VARCHAR(50) | create, update, delete, restore, approve, reject |
| entity_type | VARCHAR(50) | product, order, coupon, ai_content |
| entity_id | UUID | Target record |
| ip_address | VARCHAR(45) | |
| user_agent | TEXT | |
| metadata | JSONB | Request context, bulk op ID |
| created_at | TIMESTAMPTZ | |

### Logged Actions

| Action | Trigger |
|--------|---------|
| product.create | New product |
| product.update | Field change |
| product.delete | Soft delete |
| product.publish | is_active true |
| order.status_change | Status transition |
| order.refund | Refund initiated |
| coupon.create | New coupon |
| ai_content.approve | AI content approved |
| admin.login | Admin authentication |
| settings.update | Platform setting change |
| role.assign | RBAC change |

---

## entity_changes Table

Field-level change tracking for compliance and rollback support.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID PK | |
| audit_log_id | UUID FK | Parent audit entry |
| entity_type | VARCHAR(50) | |
| entity_id | UUID | |
| field_name | VARCHAR(100) | Column changed |
| old_value | TEXT | JSON-serialized |
| new_value | TEXT | JSON-serialized |
| created_at | TIMESTAMPTZ | |

### Example

```json
{
  "field_name": "base_price",
  "old_value": "1299.00",
  "new_value": "999.00"
}
```

---

## History Tracking Patterns

| Entity | Mechanism |
|--------|-----------|
| Products | entity_changes + entity_versions (see [08-versioning.md](08-versioning.md)) |
| Orders | order_status_history (append-only) |
| Inventory | stock_movements (immutable ledger) |
| AI content | ai_product_descriptions versions |
| Payments | payment_logs (append-only) |

---

## Implementation Approach

| Layer | Responsibility |
|-------|----------------|
| Application | Write audit_logs in service after successful mutation |
| Database trigger (optional) | Backup for direct DB access; not primary |
| entity_changes | Diff computed in service: compare old vs new entity |

**Do not** rely solely on triggers — application context (admin_id, IP) required.

---

## Rollback Strategy

Audit alone does not auto-rollback. Rollback via:

1. **Versioning tables** — restore `entity_versions` row (see doc 08)
2. **Manual admin action** — apply old_value from entity_changes
3. **Order status** — forward-only; use compensating refund, not delete

| Rollback Type | Supported |
|---------------|-----------|
| Product content | Yes via versions |
| Product price | Yes via versions (does not affect past orders) |
| Order status | No — forward status change only |
| Payment | No — refund workflow |

---

## Retention

| Table | Retention |
|-------|-----------|
| audit_logs | 7 years |
| entity_changes | 7 years |
| order_status_history | Permanent |

Archive to `audit_logs_archive` partition after 2 years. Cold storage on Railway backup.

---

## Query Patterns

```sql
-- Entity history
SELECT * FROM audit_logs
WHERE entity_type = 'product' AND entity_id = :id
ORDER BY created_at DESC;

-- Admin activity report
SELECT * FROM audit_logs
WHERE admin_id = :admin_id
  AND created_at >= :from AND created_at < :to;

-- Field changes for compliance
SELECT * FROM entity_changes
WHERE entity_id = :id ORDER BY created_at DESC;
```

---

## Related Documents

- [08 — Versioning](08-versioning.md)
- [06 — Soft Delete](06-soft-delete.md)
- [10 — Security Strategy](10-security-strategy.md)
