# Database Schema

## Overview

69 tables organized into 10 domains, managed via Drizzle ORM in `packages/db/src/schema/`.

## Domains

| Domain | Tables | Description |
|--------|--------|-------------|
| Identity & Auth | 14 | Users, roles, permissions, sessions, OTP, admin auth |
| Catalog | 16 | Categories, products, variants, attributes, collections |
| Inventory | 2 | Stock levels, stock history |
| Commerce | 8 | Carts, wishlists, coupons, orders |
| Payments | 4 | Transactions, payment logs, webhooks, invoices |
| Shipping | 2 | Shiprocket orders, tracking |
| CMS | 10 | Banners, blogs, FAQs, SEO metadata |
| Engagement | 4 | Reviews, notifications |
| Support & Ops | 6 | Tickets, audit logs, settings, feature flags |
| Platform | 2 | API keys, rate limit rules |

## Conventions

- **Primary keys:** UUID (`gen_random_uuid()`)
- **Timestamps:** `created_at`, `updated_at` on all tables; `deleted_at` for soft delete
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

Migration files are in `packages/db/drizzle/`. Forward-only strategy in production.

## Rollback

Production rollbacks use forward migrations that reverse data shape changes. Database backups are taken daily on Railway.
