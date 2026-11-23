# Performance Audit

**Date:** 22 Nov 2026

**Sources:**
- Code review of `apps/web`, `apps/api`, `database`.
- Response headers from 14 read-only production requests made today.
- Measurements recorded in earlier audits. These are labelled with their date and were not re-measured today.
  - Sept 2026 performance audit.
  - `docs/khilona-growth-transformation-2026/core-web-vitals-report.md`.

**Not done:** no new Lighthouse or CrUX run.
- Local Lighthouse is broken in this environment.
- The PageSpeed Insights anonymous quota is exhausted.
- No CrUX key is configured.

**Field Core Web Vitals data does not exist yet.** That is itself finding PERF-1.

---

## 1. Current state

| Area | Finding | Evidence |
|---|---|---|
| Hosting | Vercel functions run in `sin1` (`apps/web/vercel.json`). The API, Postgres and Redis run on Railway in Singapore. That is the right placement for Indian users. | The Sept audit measured Redis RTT at about 20–40 ms after the move, down from about 240 ms. |
| Rendering | App Router with ISR. Home and PDP revalidate every 60 s. Query-less category pages are rewritten to ISR copies at `/category-isr/...`, revalidating every 300 s. Live today: PDP `X-Vercel-Cache: HIT`, home and category `STALE`. | `apps/web/middleware.ts` (`cachedCategoryPath`); `app/(shop)/products/[slug]/page.tsx:17-32` |
| LCP (lab, Oct 2026) | Mobile about 2.4–3.2 s under slow 4G. CLS 0.000. Home TBT 3.8 s. | `core-web-vitals-report.md` |
| HTML weight (today) | Home 606 KB, of which about 199 KB is the RSC `self.__next_f` payload. Category 377 KB. PDP 244 KB (uncompressed). | Live fetch |
| JavaScript | 269 `"use client"` files totalling about 26.9k lines. `framer-motion@11` is imported in 27 files, including the always-on mega menu and mobile nav. `optimizePackageImports` covers only lucide-react and react-query. **React Compiler is not enabled for `apps/web`.** | `apps/web/next.config.ts:81`; no `reactCompiler` setting; no babel plugin |
| Fonts | Four families via `next/font`: Manrope, Inter, Roboto and Cormorant. A 'KJ Rupee' local face prevents the 84 KB Inter latin-ext download. | `app/layout.tsx` |
| Images | `next/image` with AVIF/WebP and `minimumCacheTTL` 31 days. The PDP main image uses `priority` with correct `sizes`. The home hero is preloaded. The R2 origin `pub-*.r2.dev` has no custom domain, so there is no CDN control or branded host. One homepage tile is hot-linked from `m.media-amazon.com`. | `next.config.ts:53-66`; live HTML |
| Third-party scripts | GTM and Meta load only after consent. The Cashfree SDK is dynamically imported at payment time. | `lib/analytics/consent-bootstrap.ts`, `lib/cashfree-checkout.ts:44-48` |
| API caching | `CatalogCacheService`: in-process L1 (≤30 s, ≤500 keys), then Redis, then in-flight dedupe. Any product write SCAN-deletes the whole `catalog:*` namespace. | `apps/api/src/modules/catalog/catalog-cache.service.ts`; `performance/engines/cache-engine.service.ts:152` |
| Database | About 750 products. Queries take about 10 ms in-region. The pool max is 10 and `statement_timeout` is 15 s. A trigram index exists on `products.name`. No `pg_stat_statements` dashboard is wired, although the extension was added in 0075. | `database/src/index.ts:45-93` |

## 2. Findings

| ID | Priority | Finding | Evidence | Recommendation | Test |
|---|---|---|---|---|---|
| PERF-1 | P1 | **No field (real-user) Core Web Vitals.** `WebVitalsReporter` exists, but no dashboard or alert reads it. The INP and LCP of real Indian mobile users are unknown. | `apps/web` WebVitalsReporter; `/v1/performance/*` | Persist web-vitals beacons, which the `performance` module already partly does. Add a weekly p75 LCP/INP/CLS report per page type. Add a CrUX API key so field data can be compared. | Dashboard shows p75 per template |
| PERF-2 | P1 | **Merchant feed and sitemaps are expensive to build.** The feed makes about 750 `getProduct` calls per regeneration and is stale (TECHNICAL_SEO_AUDIT SEO-2). Child sitemaps are rebuilt per request because `getProducts` is `no-store`. | `app/feed/google-merchant.xml/route.ts:57-75,132-142`; `lib/api-client.ts:98`; `lib/seo/sitemap.ts:166-207` | Serve the feed and sitemaps from one API query each, cache them in Redis, and regenerate them on product publish. | Item count check; response time < 1 s |
| PERF-3 | P2 | **Homepage payload.** 606 KB of HTML and about 199 KB of RSC props for product cards. | Live | Pass a slim `CardView` to client rails (id, slug, name, price, MRP, thumbnail, rating). Keep heavy fields server-only. | HTML size budget ≤ 350 KB in CI |
| PERF-4 | P2 | **framer-motion in global chrome.** Animation code ships on every page through the header mega menu and mobile nav. | `components/layout/mega-menu/*`, `mobile-nav/*` | Use CSS transitions for menus. Lazy-load framer-motion only in the sections that need it. Add `framer-motion` to `optimizePackageImports`. | Bundle analyser diff; TBT in lab |
| PERF-5 | P2 | **React Compiler is off for the storefront.** | `apps/web/next.config.ts` | Trial `reactCompiler: true` on a preview deployment. Measure INP, and check hydration errors in `performance_client_errors`. | A/B lab INP; zero new client errors |
| PERF-6 | P2 | **Product data staleness.** Product writes never trigger storefront revalidation. Price and stock changes reach a PDP only after about 5–12 minutes (Redis 60 s, CDN 300 s, Next fetch 300 s). Pricing and stock writes do not even clear the catalog cache. | `product-lifecycle.events.ts:81-84`; `pricing.service.ts`; `inventory.service.ts` | Emit lifecycle events from pricing and inventory writes. Call `revalidateStorefrontTags(['product:'+slug])` (debounced) from the lifecycle emitter. | Edit price → PDP shows it in < 30 s |
| PERF-7 | P2 | **Coarse cache invalidation.** A single product edit SCAN-deletes every `catalog:*` key, including categories and brands. Under bulk AI writes this would stampede the API. | `cache-engine.service.ts:152-158` | Invalidate `pdp:{id}`, `pdp:{slug}` and that product's listing keys only, and batch-invalidate at the end of bulk jobs. | Bulk-write test counts Redis deletes |
| PERF-8 | P2 | **Search query shape.** An `ILIKE` OR across name, search-meta JSON text and category EXISTS defeats the trigram index. Meilisearch was rebuilt on 26 Oct, but whether production now uses Meili or the Postgres fallback should be confirmed after each deploy. | `catalog.repository.ts:780-811`; `/v1/search/health` | Keep Meili as primary. For the fallback, add a generated `tsvector` column with a GIN index, or separate trigram indexes per field. | `EXPLAIN` uses the index |
| PERF-9 | P3 | **Image origin.** `pub-*.r2.dev` is rate-limited by Cloudflare and not intended for production. One image is hot-linked from Amazon. | Live HTML | Add an R2 custom domain (`images.khilonajunction.com`) and update `remotePatterns`. Replace the Amazon tile. | Headers show `cf-cache-status` |
| PERF-10 | P3 | **Lighthouse CI covers only desktop** `/`, `/products` and `/cart`, with a performance floor of 0.5. | `apps/web/lighthouserc.json` | Add a mobile preset and PDP and category URLs. Raise the floor once PERF-3 and PERF-4 land. | CI job |
| PERF-11 | P3 | **Per-instance timers.** Recommendation rollups (`setInterval` 24 h) and view-tracking flushes run on every API and worker instance. | `recommendations.service.ts:19-23` | Move them to BullMQ repeatable jobs on the worker only. | One run per day in logs |

## 3. Background processing load from the new AI pipeline

- The bulk backlog runs through the **Batch API**, so the API process only submits and polls. No long HTTP requests are involved, which avoids the 90 s synchronous call the wizard makes today.
- Writes from AI results are applied in chunks of 25, with one cache invalidation per chunk (PERF-7) and one debounced storefront revalidation per product.
- Image analysis uses the existing 1280 px variants. Images are never resized on the request path.

## 4. Performance budget proposal

| Metric (mobile, p75 field) | Target | Today |
|---|---|---|
| LCP | ≤ 2.5 s | Lab 2.4–3.2 s; field unknown |
| INP | ≤ 200 ms | Unknown (lab TBT 3.8 s on home suggests risk) |
| CLS | ≤ 0.1 | 0.000 (lab) |
| Home HTML | ≤ 350 KB | 606 KB |
| API p95 `/v1/products/:slug` (cache hit) | ≤ 150 ms | Sept 2026: 140–280 ms under load |
