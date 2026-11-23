# Complete Codebase Map

**Date:** 22 Nov 2026.

**Repo:** pnpm 9 + Turborepo monorepo, Node ≥ 22, TypeScript 5.7 throughout. Git remotes `origin` (`hubtechpotli/Toy-Junction`) and `toys-ecom` (`HubtechpotliMain/toys-ecom`), both **private**.

**How sizes were counted:** line counts are for git-tracked `.ts`/`.tsx`/`.sql` files. Test and generated files are included where they sit inside a folder.

---

## 1. Top level

| Path | What it is | Size |
|---|---|---|
| `apps/api` | NestJS 10 REST API with 42 feature modules and global prefix `/v1`. Deployed on Railway as two services: API and worker (`railway.json`, `railway.worker.json`). | `src/modules` ≈ 100k lines; 127 test files (16k lines) |
| `apps/web` | Customer storefront: Next.js 15.5 App Router, React 19, Tailwind 3, Zustand, React Query. Deployed on Vercel in region `sin1`. | app 111 files (6.7k), components 373 (32.8k), lib 82 (9.0k) |
| `apps/admin` | Admin console: Next.js 15 with 60+ dashboard sections. | app 195 files (27.9k), components 164 (29.9k), lib 43 (6.8k) |
| `apps/mobile` | Expo SDK 57 mobile app. | 144 files (11.7k) |
| `database` | `@repo/database`: Drizzle schema, migrations, seeds, boot migrator. | schema 61 files (10.7k); 98 SQL migrations (9.5k) |
| `packages/types` | Shared DTOs and view models (`product-view.ts`, `pim.ts`, `business-identity.ts`, …). | 23 files (4.4k) |
| `packages/ui` | Shared UI components (`data-table.tsx`, brand, motion). | 56 files (3.4k) |
| `packages/utils` | GST, currency, slug, pincode, TOTP, variant pricing. | 15 files (1.0k) |
| `packages/db` | **Stale duplicate** of `database` with its own journal. Nothing depends on it. **Delete it.** | 19 files (8.1k) |
| `packages/config` | Shared ESLint and TypeScript config. | — |
| `docs/` | About 40 folders of design, ADR, SEO and operations docs. ADRs 001–012 are in `docs/architecture`. AI design docs are in `docs/ai`. | — |
| `.github/workflows` | `ci.yml`, `quality-gate.yml`, `security-owasp.yml`, `deploy-{api,web,admin,rollback}.yml`, `ops-backup.yml`, three mobile workflows. | 11 files |
| Root clutter | About 61 untracked 0-byte junk files created by a tool hook (`({`, `now()`, `deliveryKey(a)` and others). Some are committed. Also `patch_api.js`, `.swarm/memory.db`, `PRODUCTION_AUDIT_PROGRESS.md`, `canonical-cleanup-report.*`, a stale `.next/` and `archive/`. | Clean up (SECURITY_AUDIT P3) |

---

## 2. API modules (`apps/api/src/modules`)

Sorted by size. The lines column counts TypeScript lines in each module.

| Module | Lines | Responsibility | Key files |
|---|---|---|---|
| shipping | 7,678 | Shiprocket, Amazon and multi-courier shipping, labels, tracking, webhooks | `shipping.service.ts`, `webhook-auth.ts` |
| **ai** | 7,150 | AI gateway, providers, prompts, jobs, cost, SEO, content, image and customer AI | `gateway/ai-gateway.service.ts`, `providers/*`, `services/*`, `jobs/ai-job.service.ts`, `prompts/prompt.service.ts` |
| cms | 6,296 | Pages, blogs, banners, homepage, announcements, CMS AI, cache invalidation | `engines/cms-cache-invalidation.service.ts`, `engines/cms-ai-engine.service.ts` |
| plm | 5,641 | Product lifecycle: wizard drafts, workflow, publish gate, quality, versions, bulk operations, import/export, relationships | `plm.service.ts`, `plm.repository.ts`, `governance/*`, `intelligence/*` |
| search | 4,584 | Meilisearch indexing, sync queue, Postgres fallback, autocomplete | `search-sync-publisher.service.ts`, `search-index.service.ts` |
| admin-auth | 4,340 | Admin login, sessions, TOTP, lockout, bootstrap | `admin-auth.service.ts` |
| analytics | 3,798 | Events, rollups, AI insights, product analytics | `engines/ai-insights-engine.service.ts` |
| security | 3,677 | OAuth, field encryption, secrets vault, DSAR | `engines/oauth-engine.service.ts` (**SEC-1**) |
| catalog | 3,544 | Products, categories, brands, collections, public PDP, catalog cache | `catalog.service.ts`, `catalog.repository.ts`, `catalog-cache.service.ts` |
| pim | 3,285 | PIM sections (SEO, content, specs, media, compliance, search meta), view assembler, dual-write, intelligence score | `pim.service.ts`, `pim.repository.ts`, `product-view.assembler.ts`, `media-resolver.ts` |
| orders | 3,121 | Orders, admin order views, exports, guest tracking | `orders.repository.ts` |
| cx | 2,818 | Recommendations, smart collections, CX jobs | `engines/*` |
| performance | 2,593 | Cache engine, client-error ingestion, web vitals, rate-limit rules | `engines/cache-engine.service.ts` |
| auth | 2,508 | Customer OTP, JWT, refresh rotation, OAuth routes | `auth.controller.ts`, `auth.service.ts` |
| seo | 2,281 | Metadata, redirects, slug history, FAQs, audits, control center, sitemap queue | `engines/seo-control-center.service.ts`, `engines/slug-manager.service.ts` |
| media | 2,256 | DAM upload, R2, sharp processing, media AI | `media-storage.service.ts`, `media-processing.service.ts` |
| marketing | 2,236 | Campaigns, marketing AI | — |
| notifications | 1,691 | Email, SMS, WhatsApp and push queues | `email-queue-processor.service.ts` |
| returns, ops, quality, rbac, invoices, cart, checkout | 1,000–1,500 each | Returns and refunds; ops health and CI hooks; quality gate; RBAC; GST invoices; cart; Cashfree and COD checkout | `ops/engines/health-aggregator.service.ts` |
| wms, payments, inventory, discovery, audit, fulfillment, pricing, reviews, recommendations, wishlist, users | 400–900 each | Warehouses, payments and webhooks, stock, discovery dimensions, audit log, fulfilment, variant pricing, reviews, rollups, wishlist, customers | `payments.service.ts` (Cashfree HMAC) |
| health, product-qa, loyalty, settings, support, webhooks, session | < 260 each | Small utility modules | — |

**Cross-cutting code (`apps/api/src/common`):** guards (throttler, DB rate limit, signed request, CSRF, step-up), filters, interceptors (request logging), observability (Sentry, OTel), `storefront-revalidate.ts`, DTOs, RBAC helpers.

**Other folders:** `apps/api/src/config` (`env.schema.ts`, `config.service.ts`) and `apps/api/src/queue/queue.module.ts` (BullMQ, roles, workers).

---

## 3. Storefront (`apps/web`)

| Area | Path |
|---|---|
| Route groups | `app/(shop)` — home, `(listing)` (search, products), `categories`, `category-isr` (ISR copies), `brands`, `collections`, `explore`, `products/[slug]`. Also `(content)` (blog, pages, policies, about, track-order …), `(checkout)`, `(account)` and `(auth)`. |
| Special routes | `sitemap.xml/route.ts`, `sitemaps/[name]/route.ts`, `robots.ts`, `feed/google-merchant.xml/route.ts`, `api/proxy/[...path]`, `api/revalidate`, `preview/[token]`, `actions/auth.ts` (the only server action) |
| Middleware | `middleware.ts`: lowercase and legacy redirects, auth refresh, `guest_id`, `x-pathname`, category ISR rewrite. **Open redirect at :202-203.** |
| SEO engine | `lib/seo-engine.ts` (metadata, thin-page gating), `lib/json-ld.ts`, `lib/seo/sitemap.ts`, `lib/seo/route-gates.ts`, `lib/seo/legacy-redirect.ts` |
| Data layer | `lib/api-client.ts` (`apiFetch`, render key), `lib/api.ts` (tagged fetches) |
| PDP | `components/products/pdp/*`: `ProductPageLayout`, `ProductGallery`, `ProductBuyBox`, `ProductShippingPincode`, lazy sections |
| Listing | `CategoryPageView`, `FilterSidebar`, `PlpToolbar`, `ProductListingLoadMore` |
| Cart and checkout | `stores/cart-store.ts`, `components/checkout/CheckoutShell.tsx`, `lib/cashfree-checkout.ts` |
| Analytics | `lib/analytics/consent-bootstrap.ts`, `lib/analytics/events.ts`, `instrumentation-client.ts` |
| Tests | `e2e/` (Playwright, axe, visual), vitest for `lib/**/*.test.ts` and `components/**` |

## 4. Admin (`apps/admin`)

- **Dashboard sections:** products, variants, attributes, categories, brands, collections, media, publishing, approval-queue, validation-dashboard, quality, bulk-operations, import-products, export-products, **ai**, **bulk-ai-seo**, seo, search-platform, cms, blogs, banners, homepage, marketing, coupons, orders, oms, fulfillment, shipping, warehouses, inventory, returns, customers, cx, reviews, analytics, product-analytics, product-dashboard, reports, performance, ops, security, roles, admins, audit-logs, notifications, support, settings, sales and discovery.
- **Product wizard:** `components/products/wizard/EnterpriseProductWizard.tsx`, with `wizard-config.ts` and `useAiJob.ts`.
- **SEO components:** `components/seo/bulk-seo-review.tsx` and `components/seo/control-center-panel.tsx`.
- **API client:** `lib/api/index.ts` (`aiApi`, `plmApi`, `pimApi` and others).

## 5. Database (`database`)

- **Schema:** 34 files in `src/schema/` — `catalog`, `pim`, `governance`, `intelligence`, `media`, `ai`, `cms`, `search`, `commerce`, `orders-ext`, `payments`, `shipping`, `courier`, `inventory`, `wms`, `auth`, `customers`, `cx`, `analytics`, `marketing`, `security`, `security-ext`, `platform`, `ops`, `performance`, `quality`, `support`, `system`, `pricing`, `discovery`, `engagement`, `recommendations`, `notifications-queue`, plus `_shared`.
- **Migrations:** `drizzle/` (0000–0097, gaps and orphans noted) plus `drizzle/down/`. The journal is at `meta/_journal.json`. **`0081_absurd_speed.sql` is destructive.**
- **Scripts:** `scripts/run-migrate.cjs` (the boot migrator) and `scripts/purge-demo-products.mjs`.
- **Tests:** `tests/schema-drift.test.ts` and `tests/migrate-seed.test.ts`.

## 6. Operations and deployment

| Concern | Where |
|---|---|
| CI | `.github/workflows/ci.yml` runs typecheck, lint, tests, build, and API integration tests against Postgres and Redis. |
| Deploy | Railway (API and worker) via `deploy-api.yml` or auto-deploy. Vercel (web and admin) via `deploy-web.yml` and `deploy-admin.yml`, **with no CI gate**. |
| Backups | `ops-backup.yml` (**dump step skipped**), `apps/api/scripts/ops/backup-database.mjs` (**broken**), `docs/runbooks/disaster-recovery.md` |
| Runbooks | `docs/runbooks/{deployment,disaster-recovery,incident-response,production-readiness}.md`, `docs/ops/*` |
| Monitoring | Sentry (API and mobile; web via client-error ingestion), `/v1/health/{live,ready}`, `/v1/ops/health`, admin `/ops` and `/performance`. Alerts go to `OPS_ALERT_WEBHOOK_URL` or Slack. |
