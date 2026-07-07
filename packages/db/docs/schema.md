# packages/db — Schema

Schema defined in `src/schema/` using Drizzle ORM.

## Full Reference

See [docs/database/schema.md](../../../docs/database/schema.md) for complete table documentation.

## Key Tables

| Table | Domain | Purpose |
|-------|--------|---------|
| `users` | Auth | Customer accounts |
| `admins` | Auth | Admin accounts |
| `roles`, `permissions` | Auth | RBAC |
| `products`, `product_variants` | Catalog | Product catalog |
| `product_images` | Catalog | Product media |
| `categories`, `brands` | Catalog | Taxonomy |
| `collections` | Catalog | Editorial groupings |
| `carts`, `cart_items` | Commerce | Shopping carts |
| `orders`, `order_items` | Commerce | Orders |
| `payments` | Payments | Cashfree transactions |
| `shipments` | Shipping | Shiprocket AWB |
| `reviews` | Engagement | Product reviews |
| `settings` | Platform | Store configuration |

## Conventions

- Primary keys: UUID (`uuid` type with `defaultRandom()`)
- Timestamps: `created_at`, `updated_at` on all tables
- Soft delete: `deleted_at` where applicable
- Money: stored in paise (integer) to avoid floating point

## Changes

1. Edit schema file in `src/schema/`
2. Run `pnpm db:generate`
3. Review generated SQL in `drizzle/`
4. Run `pnpm db:migrate`
