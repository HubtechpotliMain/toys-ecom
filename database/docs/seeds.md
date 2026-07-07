# Seeds

Run: `pnpm db:seed`

Seeds are **idempotent** (`onConflictDoNothing` / `onConflictDoUpdate` where needed).

| Module | File | Content |
|--------|------|---------|
| Auth | `01-auth.ts` | Customer role, super_admin, permissions |
| Catalog | `02-catalog.ts` | 10 categories, 20 brands, 50 products |
| Collections | `03-collections.ts` | 5 curated collections |
| Marketing | `04-marketing.ts` | Coupons, summer promotion, banner |
| CMS | `05-cms.ts` | About page, blog, FAQs, privacy policy |
| Customers | `06-customers.ts` | 5 demo users with addresses |
| Orders | `07-orders.ts` | 10 orders across statuses |
| Warehouse | `08-warehouse.ts` | Mumbai FC + stock locations |

Orchestrator: `src/seeds/index.ts`
