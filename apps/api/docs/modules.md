# apps/api — Modules

26 feature modules in `src/modules/`.

| Module | Path Prefix | Purpose | Status |
|--------|-------------|---------|--------|
| auth | `/v1/auth` | Customer authentication | Working |
| admin-auth | `/v1/admin/auth` | Admin authentication | Working |
| rbac | `/v1/admin/roles` | Roles and permissions | Partial |
| users | `/v1/users`, `/v1/admin/customers` | Customer profiles | Partial |
| catalog | `/v1/products`, `/v1/admin/products` | Products, categories, brands | Partial |
| inventory | `/v1/admin/inventory` | Stock levels | Partial |
| cart | `/v1/cart` | Shopping cart | Working |
| wishlist | `/v1/wishlist` | Wishlist | Working |
| pricing | `/v1/admin/coupons` | Coupons and pricing rules | Partial |
| orders | `/v1/orders`, `/v1/admin/orders` | Order management | Partial |
| payments | `/v1/payments` | Cashfree integration | Partial |
| shipping | `/v1/shipping` | Shiprocket integration | Partial |
| media | `/v1/admin/media` | R2 presigned uploads | Partial |
| search | `/v1/search` | Meilisearch queries | Requires Redis |
| reviews | `/v1/reviews`, `/v1/admin/reviews` | Product reviews | Partial |
| cms | `/v1/admin/cms` | Homepage, banners, blogs | Partial |
| notifications | `/v1/admin/notifications` | Email broadcasts | Partial |
| support | `/v1/support`, `/v1/admin/support` | Support tickets | Partial |
| seo | `/v1/admin/seo` | SEO metadata management | Partial |
| analytics | `/v1/admin/analytics` | Business metrics | Scaffolded |
| audit | `/v1/admin/audit` | Admin action logs | Partial |
| settings | `/v1/admin/settings` | Platform settings | Partial |
| webhooks | `/v1/webhooks` | Cashfree, Shiprocket callbacks | Partial |
| health | `/v1/health` | Health checks | Working |

**Status key:** Working = end-to-end functional; Partial = exists but has gaps; Scaffolded = module exists, minimal implementation.

See [Enterprise Readiness Report](../../../docs/enterprise-readiness-report.md) for detailed gap analysis.
