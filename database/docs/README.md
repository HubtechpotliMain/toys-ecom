# @repo/database

Enterprise Drizzle ORM package for Khilona Junction (Toy E-com).

## Package layout

```
database/
├── src/
│   ├── index.ts          # createDatabase, checkDatabaseHealth, withTransaction
│   ├── migrate.ts
│   ├── load-env.ts
│   ├── schema/           # 126 tables across 18 modules
│   ├── seeds/            # Modular idempotent seeds
│   ├── queries/          # Reusable query helpers
│   └── lib/              # transactions, errors
├── drizzle/              # Forward migrations (0000 baseline + 0001 enterprise + 0010 indexes)
├── drizzle/down/         # Manual rollback SQL
├── tests/                # Vitest unit/integration tests
└── docs/
```

## Commands

| Command | Description |
|---------|-------------|
| `pnpm db:generate` | Generate migration from schema changes |
| `pnpm db:migrate` | Apply pending migrations |
| `pnpm db:seed` | Run modular seeds |

## Migrations

| File | Purpose |
|------|---------|
| `0000_condemned_skin.sql` | Baseline (69 tables) — **never edit** |
| `0001_melted_harrier.sql` | Enterprise extensions (~57 new tables + column alters) |
| `0010_indexes.sql` | CHECK constraints, partial indexes, GIN on analytics |

Rollback scripts live in `drizzle/down/`.

## Seeds

Modular seeds in `src/seeds/`:

1. Auth (admin + roles)
2. Catalog (10 categories, 20 brands, 50 products)
3. Collections
4. Marketing (coupons, promotions, banners)
5. CMS (pages, blogs, FAQs, policies)
6. Customers (5 demo users)
7. Orders (10 varied status)
8. Warehouse (default Mumbai FC)

Admin: `admin@toyecom.com` / `Admin@123456`

## Queries

- `getProductBySlug(db, slug)` — product with variants and images
- `listOrdersCursor(db, userId, cursor, limit)` — cursor-paginated orders
- `getDashboardStats(db)` — admin dashboard aggregates

## Tests

```bash
pnpm --filter @repo/database test
```

Set `TEST_DATABASE_URL` for integration smoke tests.

## Related

- [Architecture docs](../../docs/database/README.md)
- [@repo/db shim](../../packages/db/docs/README.md) (deprecated)
