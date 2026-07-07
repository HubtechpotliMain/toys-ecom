# Document 1 — Database Philosophy

**Khilona Junction Enterprise Database Architecture**  
**Version:** 1.0 · **Phase:** 2

---

## Why PostgreSQL

| Factor | PostgreSQL Advantage |
|--------|---------------------|
| ACID compliance | Order, payment, inventory require strict transactions |
| Relational integrity | Complex catalog, order, and auth relationships |
| JSONB | Flexible product attributes, CMS config, AI metadata without schema churn |
| Full-text search | Supplement to Meilisearch for admin and fallback |
| Mature ecosystem | Railway hosting, PgBouncer, read replicas, pg_dump |
| Extensions | `pgcrypto`, `uuid-ossp`, `pg_trgm` for slugs and fuzzy search |
| Partitioning | Native table partitioning for orders at millions of rows |
| 10-year maintainability | Industry standard; largest talent pool in India |

### Alternatives Considered

| Alternative | Why Not Primary |
|-------------|-----------------|
| MongoDB | Weak cross-entity transactions for checkout; relational commerce fits SQL |
| MySQL | PostgreSQL JSONB, partial indexes, and partitioning superior for our needs |
| CockroachDB | Operational complexity overkill for single-region India launch |
| Separate DB per service | Premature; modular monolith with one PostgreSQL instance until 50K+ concurrent |

**Decision:** Single PostgreSQL 16 primary database. Meilisearch for search index (derived). Redis for cache and queues (not source of truth).

---

## Why Relational Design

Khilona Junction data is inherently relational:

- Products belong to categories and brands
- Orders contain line items referencing variants at point-in-time prices
- Inventory must reconcile with stock movements
- RBAC maps users → roles → permissions

Relational design enforces referential integrity at the database layer, not only in application code.

---

## Normalization Strategy

**Default: Third Normal Form (3NF)** for transactional tables.

| Domain | Normalization | Rationale |
|--------|---------------|-----------|
| Catalog | 3NF | Attributes in EAV pattern; avoid duplicating brand/category names on products |
| Orders | 3NF + snapshot denorm | Line items snapshot price/title at purchase time |
| Analytics | Denormalized | `event_tracking`, `dashboard_snapshots` optimized for reads |
| AI cache | Denormalized | Store generated output with source hash for idempotency |
| Settings | Key-value acceptable | `settings` table with typed values |

---

## Controlled Denormalization

Denormalize **only** when measured read benefit exceeds write complexity:

| Location | Denormalized Field | Source of Truth |
|----------|-------------------|-----------------|
| `order_items` | `product_name`, `sku`, `unit_price`, `gst_rate` | Snapshot at order time |
| `products` | `view_count` | Incremented async; rebuildable from analytics |
| `products` | `average_rating`, `review_count` | Updated by trigger/job from `reviews` |
| `dashboard_snapshots` | Aggregated metrics | Computed from transactional tables |
| `seo_metadata` | `rendered_json_ld` | Generated from product + template |

**Rule:** Denormalized fields must be rebuildable from source tables via batch job.

---

## UUID Strategy

| Decision | Detail |
|----------|--------|
| Type | `UUID` (128-bit), generated via `gen_random_uuid()` |
| Primary keys | UUID on all tables |
| External exposure | UUIDs safe in URLs and APIs (no sequential leak) |
| Index size | Acceptable at our scale; monitor at 100M+ rows |
| Join performance | B-tree on UUID sufficient with proper indexes |

### Alternatives

| Alternative | Trade-off |
|-------------|-----------|
| BIGINT serial | Smaller indexes; exposes order volume; harder distributed ID generation |
| ULID | Sortable by time; less native PostgreSQL support |
| UUID v7 | Time-sortable UUID; adopt when PostgreSQL 17+ or extension available |

**Decision:** UUID v4 (`gen_random_uuid()`) for all PKs. Evaluate UUID v7 for `orders` partition keys at scale.

---

## Primary Key Conventions

- Column name: `id`
- Type: `UUID NOT NULL DEFAULT gen_random_uuid()`
- Never reuse IDs across tables
- Never expose internal sequential counters to customers (use `order_number` separate)

---

## Foreign Key Conventions

- Column name: `{entity}_id` (e.g. `product_id`, `user_id`)
- Type: `UUID NOT NULL` (nullable only when relationship optional)
- Always indexed
- Explicit `ON DELETE` rule per relationship (see [04-constraints.md](04-constraints.md))
- No polymorphic FKs without bridge table (use `reference_type` + `reference_id` only in audit/log tables)

---

## Naming Conventions

| Element | Convention | Example |
|---------|------------|---------|
| Tables | snake_case, plural | `product_variants` |
| Columns | snake_case | `created_at`, `base_price` |
| Primary key | `id` | `id UUID` |
| Foreign key | `{table_singular}_id` | `product_id` |
| Booleans | `is_` or `has_` prefix | `is_active`, `has_variants` |
| Timestamps | `_at` suffix | `created_at`, `shipped_at` |
| Counts | `_count` suffix | `view_count` |
| Indexes | `idx_{table}_{columns}` | `idx_orders_user_created` |
| Unique indexes | `uq_{table}_{columns}` | `uq_products_slug_active` |

---

## Timestamp Strategy

| Column | Type | Default | Purpose |
|--------|------|---------|---------|
| `created_at` | `TIMESTAMPTZ` | `NOW()` | Immutable creation time |
| `updated_at` | `TIMESTAMPTZ` | `NOW()` | Last modification; app/trigger updates |
| `deleted_at` | `TIMESTAMPTZ` | `NULL` | Soft delete marker |
| Event times | `TIMESTAMPTZ` | — | `shipped_at`, `paid_at`, etc. |

All timestamps use `TIMESTAMPTZ` (timestamp with time zone).

---

## Timezone Strategy

| Layer | Timezone |
|-------|----------|
| Database storage | UTC (`TIMESTAMPTZ`) |
| Application display | `Asia/Kolkata` (IST) |
| Reports | IST with explicit timezone in export |
| Scheduled jobs | UTC internally; cron defined in IST where business-relevant |

**Rule:** Never store local time without timezone. Never use `TIMESTAMP WITHOUT TIME ZONE`.

---

## Currency Handling

| Decision | Detail |
|----------|--------|
| Primary currency | INR (Indian Rupee) |
| Storage | `NUMERIC(12, 2)` — rupees with 2 decimal places |
| Alternative | BIGINT paise rejected for display complexity; NUMERIC preferred for GST precision |
| Multi-currency (future) | Add `currency_code CHAR(3)` + `exchange_rate` on orders; store amounts in order currency |

---

## Money Precision

| Field Type | Precision | Example |
|------------|-----------|---------|
| Prices | `NUMERIC(12, 2)` | ₹99,99,999.99 max |
| GST rates | `NUMERIC(5, 2)` | 18.00% |
| Percentages | `NUMERIC(5, 2)` | Discount 15.50% |
| Quantities | `INTEGER` | Whole units only |
| Weights | `NUMERIC(8, 3)` | kg for shipping |

**Rule:** Never use `FLOAT` or `DOUBLE PRECISION` for money. All arithmetic in database uses NUMERIC.

---

## JSONB Usage Guidelines

Use JSONB when schema is genuinely variable; prefer columns when queryable and stable.

| Approved Use | Example |
|--------------|---------|
| Product schema markup | `products.schema_markup` |
| CMS section config | `homepage_sections.config` |
| AI prompt context | `ai_prompt_history.request_payload` |
| Feature flag rules | `feature_flags.conditions` |
| Address validation response | `customer_addresses.metadata` |
| Webhook payloads | `payment_webhooks.raw_payload` |

| Avoid JSONB For | Prefer |
|-----------------|--------|
| Filterable product attributes | `product_attribute_values` EAV |
| Order totals | Dedicated NUMERIC columns |
| User email | `VARCHAR` column |

**JSONB rules:**

- Index with GIN only when querying keys (`@>`, `?`, `jsonb_path_ops`)
- Validate structure in application layer (Zod)
- Document expected schema in table comment

---

## Soft Delete Strategy

See [06-soft-delete.md](06-soft-delete.md).

**Summary:** `deleted_at TIMESTAMPTZ NULL` on user-facing entities. Default queries filter `WHERE deleted_at IS NULL`. Partial unique indexes enforce uniqueness among active rows only.

---

## Audit Strategy

See [07-audit-system.md](07-audit-system.md).

**Summary:** `created_by`, `updated_by` on mutable admin entities. Append-only `audit_logs` and `entity_changes` for compliance. No silent overwrites of financial records.

---

## Data Retention Policy

| Data Type | Retention | After Retention |
|-----------|-----------|-----------------|
| Orders | Permanent (legal/tax: 7+ years India) | Archive to cold storage |
| Payments | 7 years minimum | Archive with orders |
| Customer PII | Active account + 2 years inactive | Anonymize on request |
| Sessions | 90 days | Hard delete |
| OTP records | 24 hours | Hard delete |
| AI search logs | 90 days | Aggregate then delete |
| Error logs | 30 days | Delete |
| Audit logs | 7 years | Archive |
| Analytics events | 2 years raw; aggregates permanent | Partition drop |

---

## Archiving Policy

| Trigger | Action |
|---------|--------|
| Orders > 2 years old | Move to `orders_archive` partition/table |
| Soft-deleted > 90 days | Permanent delete job (non-financial entities) |
| AI cache expired | Delete by `expires_at` |
| Email queue sent | Delete after 30 days |

Archive tables same schema; read-only access for support and compliance.

---

## Related Documents

- [02 — ER Diagram](02-er-diagram.md)
- [03 — Complete Schema](03-complete-schema.md)
- [09 — Performance Strategy](09-performance-strategy.md)
- [10 — Security Strategy](10-security-strategy.md)
