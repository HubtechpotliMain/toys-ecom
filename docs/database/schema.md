# Database Schema

## Overview

**126 tables** across 18 schema modules, managed via Drizzle ORM in `database/` as **`@repo/database`**.

The legacy `packages/db` (`@repo/db`) package is a **deprecated shim** that re-exports `@repo/database`.

## Package

| Item | Path |
|------|------|
| Source of truth | `database/src/schema/` |
| Migrations | `database/drizzle/` |
| Seeds | `database/src/seeds/` |
| Queries | `database/src/queries/` |

## Domains

| Domain | Tables (approx.) | Schema file |
|--------|------------------|-------------|
| Identity & Auth | 15 | `auth.ts` |
| Catalog | 22 | `catalog.ts` |
| Inventory | 8 | `inventory.ts` |
| Customers | 3 | `customers.ts` |
| Commerce | 8 | `commerce.ts` |
| Orders extensions | 5 | `orders-ext.ts` |
| Payments | 4 | `payments.ts` |
| Shipping | 3 | `shipping.ts` |
| CMS | 16 | `cms.ts` |
| Engagement | 7 | `engagement.ts` |
| Marketing | 8 | `marketing.ts` |
| AI | 8 | `ai.ts` |
| Analytics | 8 | `analytics.ts` |
| Notifications | 5 | `notifications-queue.ts` + `engagement.ts` |
| System | 4 | `system.ts` |
| Support & Ops | 6 | `support.ts` |
| Platform | 2 | `platform.ts` |

## Conventions

- **Primary keys:** UUID (`gen_random_uuid()`)
- **Timestamps:** `created_at`, `updated_at` on all tables; `deleted_at` for soft delete where applicable
- **Audit:** `created_by`, `updated_by`, `deleted_by` on admin-mutated entities
- **Money:** `NUMERIC(12,2)` in INR
- **Slugs:** Unique with partial index `WHERE deleted_at IS NULL`

## Migrations

```bash
# Generate migration after schema changes
pnpm db:generate

# Apply migrations
pnpm db:migrate

# Seed initial data
pnpm db:seed
```

| Migration | Purpose |
|-----------|---------|
| `0000_condemned_skin.sql` | Baseline (69 tables) — never edit |
| `0001_melted_harrier.sql` | Enterprise extensions |
| `0010_indexes.sql` | CHECK constraints and performance indexes |

Rollback SQL: `database/drizzle/down/`

## Related

- [database/docs/README.md](../../database/docs/README.md)
- [03 — Complete Schema](03-complete-schema.md)
