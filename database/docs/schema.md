# Schema modules

| Module | File | Tables |
|--------|------|--------|
| Auth | `auth.ts` | users, roles, admins, sessions, OTP |
| Catalog | `catalog.ts` | products, categories, brands, collections |
| Inventory | `inventory.ts` | warehouses, inventory, stock history |
| Customers | `customers.ts` | preferences, activity, saved payments |
| Commerce | `commerce.ts` | carts, orders, coupons, wishlists |
| Orders ext | `orders-ext.ts` | status history, refunds, returns |
| Payments | `payments.ts` | transactions, webhooks |
| Shipping | `shipping.ts` | Shiprocket, tracking events |
| CMS | `cms.ts` | pages, blogs, SEO, policies |
| Engagement | `engagement.ts` | reviews, Q&A, notifications |
| Marketing | `marketing.ts` | promotions, gift cards, loyalty |
| AI | `ai.ts` | generated content, embeddings metadata |
| Analytics | `analytics.ts` | event tracking, daily snapshots |
| Notifications | `notifications-queue.ts` | email/SMS/push queues |
| System | `system.ts` | background jobs, entity changes |
| Support | `support.ts` | tickets, audit logs, settings |
| Platform | `platform.ts` | API keys, rate limits |

Shared column helpers: `src/schema/_shared.ts` (`timestamps`, `softDelete`, `auditColumns`, `versionColumn`, `metadataColumn`).

See [complete schema reference](../../docs/database/03-complete-schema.md).
