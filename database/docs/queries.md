# Queries layer

Thin, framework-agnostic query helpers in `src/queries/`. No NestJS dependencies.

## Catalog

`getProductBySlug(db, slug)` — single product with category, brand, variants, and images.

## Orders

`listOrdersCursor(db, userId, cursor?, limit)` — cursor pagination by `created_at`.

## Analytics

`getDashboardStats(db)` — user count, active products, 30-day orders and revenue.

Import from `@repo/database` or `@repo/database` queries export.
