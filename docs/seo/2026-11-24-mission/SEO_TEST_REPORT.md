# SEO Test Report

> **Update, 24 Nov 2026 (later the same day).** The four commits described here were approved, merged to `main` on both repositories and deployed at 02:20 UTC (`5a7a0f82`). Post-deploy checks on the live site passed. Phase 2 work is on the same branch, not yet deployed. The Cloudflare caching check listed under "Not tested" is now verified live. Phase 2 tests: `../SEO_TEST_REPORT.md`.

**Date:** 24 Nov 2026 · **Branch:** `claude/seo-mission-nov24` at commit `ad99c150` (code) · All runs were in the isolated worktree on Windows, Node 22.

## 1. Automated suites

| Package | Command | Result |
|---|---|---|
| Storefront (`apps/web`) | `vitest run` | **370 passed**, 51 files, 0 failed |
| API (`apps/api`) | `vitest run` | **1,433 passed**, 12 skipped, 134 files, 0 failed |
| Admin (`apps/admin`) | `pnpm test:unit` (vitest part) | 286 passed, **1 failed** on the first run; see below |
| Admin SEO components | `vitest run components/seo` | 12 passed |

**The one admin failure** was `blogs/[id]/publish-flow.test.tsx`, a file this branch does not touch. It passed when re-run alone (5 of 5; the test itself takes 5.7 s). It timed out only while the API suite was running on the same machine. Treat it as a slow test, not a regression; it is worth giving that test a longer timeout.

## 2. Type checks and lint

| Check | Result |
|---|---|
| `tsc --noEmit` in `apps/web` | Clean |
| `tsc --noEmit` in `apps/api` | Clean |
| `tsc --noEmit` in `apps/admin` | Clean |
| ESLint on every storefront file changed | Clean |
| `next build` (storefront, production) | **Succeeds** |

The first build **failed** on a lint error in a test file added tonight (`no-explicit-any`). Unit tests and `tsc` had both passed. It was fixed and the build re-run. Recorded here because it shows the build is the check that matters: the same error would have failed the Cloudflare build.

## 3. Build output (route types)

| Route | Before | After |
|---|---|---|
| `/categories/[slug]` | Dynamic | **Cached (ISR)** |
| `/categories/[slug]/[sub]` | Dynamic | **Cached (ISR)** |
| `/category-isr/…` | Cached in theory, never in practice | Removed |
| `/category-filtered/…` | — | Dynamic, reachable only by rewrite |
| `/sitemaps/[name]` | Dynamic | **Cached (ISR)** |
| `/products/[slug]` | Cached | Cached |

## 4. Behaviour verified on a local production build

`next start` on the build above, reading from the live read-only catalogue API. One request at a time.

### Category routing

| Request | Status | Cache | Time | Canonical | Result |
|---|---|---|---|---|---|
| `/categories/remote-control-rc` (first) | 200 | MISS | 4,031 ms | self | 40 products |
| same (second) | 200 | **HIT** | **62 ms** | self | same |
| same, with a guest cookie | 200 | HIT | 42 ms | self | same |
| same, `?utm_source=…&gclid=…` | 200 | HIT | 45 ms | self | Tracking parameters keep the cached page |
| `/categories/musical-toy/interactive-musical-toys` (first / second) | 200 | MISS / HIT | 541 / 24 ms | self | 40 products |
| `…/remote-control-rc?page=2` | 200 | dynamic | 322 ms | self with `?page=2` | Title ends "– Page 2"; a different first product |
| `…/remote-control-rc?sort=price_asc` | 200 | dynamic | 291 ms | base listing | A different first product |
| subcategory `?page=2` | 200 | dynamic | 268 ms | self with `?page=2` | 20 products (the remainder) |
| `/categories/musical-toy?subcategory=interactive-musical-toys` | 308 | — | — | — | → path form |
| `/categories/Remote-Control-RC` | 308 | — | — | — | → lowercase |
| `/categories/nope-xyz` | **404** | — | — | none | `noindex` |
| `/categories/musical-toy/nope-xyz` | **404** | — | — | none | `noindex` |
| `/categories/nope-xyz?sort=price_asc` | **404** | — | — | none | `noindex` |
| `/category-filtered/remote-control-rc` (direct) | **404** | — | — | — | Not a second URL |

Before the change the same build answered `private, no-cache, no-store` for the unfiltered category on every request, with `x-middleware-rewrite: /category-isr/…` present.

### Product page

| Check | Result |
|---|---|
| Links to other products in the HTML | **8** (was 0) |
| Listing links in the new block | 2: subcategory and category. No brand link, correctly, because the brand is "Generic" |
| Offer markup | Price 493.00; struck-through price 549.00; free shipping to IN (493 ≥ 300); 7-day return policy; **no** `returnFees` |
| WebSite markup | No `potentialAction` |
| Cache | MISS then HIT (976 ms → 29 ms) |

### Sitemaps

| File | First | Second | URLs |
|---|---|---|---|
| `/sitemap.xml` | cached | cached | 7 children, no `lastmod` |
| `/sitemaps/pages.xml` | MISS 26 ms | HIT 9 ms | 17 |
| `/sitemaps/categories.xml` | MISS 2,032 ms | **HIT 7 ms** | 66 |
| `/sitemaps/products-0.xml` | MISS 1,686 ms | — | 749 |
| `/sitemaps/nope.xml` | 404 | — | — |

### Not-found handling

| Request | Status |
|---|---|
| `/products/no-such-product-xyz` | 404 |
| `/blog/no-such-post-xyz` | 404 |
| `/policies/shipping-policy` | 200 |

## 5. Unit tests added, and what each protects

| Test | Protects |
|---|---|
| `isDefinitiveApiMiss` (3) | A 429, 5xx or network error is never cached as "not found"; builds still succeed when the API is down |
| `productJsonLd offer facts` (4) | MRP only when higher; free shipping only at the threshold; no free-returns claim; no invented rating, identifier or brand |
| `websiteJsonLd` (1) | No search action on a blocked route |
| `renderIndex` (1) | No fabricated `lastmod` |
| `buildRelatedLinks` (4) | Lowercase listing links; placeholder brands skipped; at most 8 unique products; never the product itself |
| `feedPrices` (3) | Sale price only with a genuine higher MRP; a product with no usable price is skipped |
| `category routing` (13) | The cached page is never rewritten; every rendering parameter is; direct access to the on-demand route is 404 |
| `StorefrontProductRevalidator` (6) | Debounce, per-product tags, blanket tag for bulk edits, never throws |
| `buildSeoFindings: catalogue facts` (3) | Each gap is reported with its count; a figure whose query failed is skipped, not shown as zero |

## 6. Not tested

| Item | Reason |
|---|---|
| The Cloudflare Workers runtime | Verified on `next start`. OpenNext adds its own cache layer; confirm with the header check after deploy |
| Product revalidation against the real storefront | Needs the deployed API and a matching secret |
| The new control-center SQL against PostgreSQL | No database is reachable from this session. The rule logic is unit-tested and each query is wrapped so a failure yields "unknown" rather than an error. **Check the admin SEO page once after deploy** |
| Google Rich Results Test | Needs a deployed URL |
| Browser rendering of the new link block | Not opened in a browser. It is plain server-rendered markup using existing design tokens; look at one product page after deploy |
| Checkout, cart, account | Not touched by this branch; covered by the existing suites, which pass |
| End-to-end (Playwright) suites | Not run |
