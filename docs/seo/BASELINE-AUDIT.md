# Khilona Junction — Baseline SEO Audit (live probe, 2026-10-19)

Builds on [`docs/seo-audit-2026-10/README.md`](../seo-audit-2026-10/README.md) (2026-10-18). This file records what was **re-verified against production today**, what was **fixed in the working tree**, and what remains **suspected or blocked**. Nothing here has been deployed.

Legend: **VERIFIED** (reproduced against production/API today) · **FIXED-LOCAL** (code changed, tests pass, not deployed) · **SUSPECTED** (plausible, not proven) · **BLOCKED** (needs access) · **APPROVAL** (owner decision).

## 1. The historical lead: sitemap / feed pagination — RESOLVED IN PRODUCTION

| Check | Result | Reproduce |
|---|---|---|
| API catalog size | 368 published products | `GET api.khilonajunction.com/v1/products?limit=100&page=1` → `meta total` |
| `/sitemaps/products-0.xml` | **368** `<url>`, 0 duplicates, all `/products/` | `curl -s …/sitemaps/products-0.xml \| grep -c "<url>"` |
| `/feed/google-merchant.xml` | **366** `<item>` (see S1) | `curl -s …/feed/google-merchant.xml \| grep -c "<item>"` |
| Sitemap index | 7 children (pages, categories, brands, collections, explore, blog, products-0) | `/sitemap.xml` |
| robots.txt | 200; blocks cart/checkout/account/search/sort params; lists the sitemap index; canonical host `www` | `/robots.txt` |
| Apex | `khilonajunction.com` → 308 → `www` | `curl -sI` |

The commit `9adb5ef0` fix is live. The earlier "342" figure is stale: the catalog is now 368.

## 2. Verified defects

| ID | Sev | Defect | Evidence | Impact | Status |
|---|---|---|---|---|---|
| V1 | **P1** | **Corrupt product FAQs publish invalid FAQPage JSON-LD and show blank answers on the PDP.** 256 of 367 products have FAQ entries whose `answer` is empty; 73 have the answer saved as a *separate question* ("Answer: It is 23 cm tall."). Example: `/products/naruto-taekwondo-action-figure` emits `Question` objects with `acceptedAnswer.text: ""`. | Catalog scan of all 368 `/v1/products/{slug}` payloads: 334 usable pairs vs 1,458 recoverable; `ProductFaqsSection` renders `{faq.answer}` unguarded. Root: `asFaqs` in `packages/types/src/product-view.ts` copied entries verbatim; data was saved misaligned (admin/AI save path). | Invalid structured data on ~70% of PDPs, empty accordion answers (trust/UX). | **FIXED-LOCAL** (`repairFaqs`: re-pairs using stored text only, strips Q/A labels, drops unanswerable entries; 7 products end with no FAQ). Underlying data still needs a one-off cleanup + a write-path fix (APPROVAL: production data write). |
| V2 | P2 | **Open-ended age sentinel leaks into structured data and the feed.** 22 products have `age_max = 999` (months = "no limit"); JSON-LD emitted `suggestedMaxAge: 83.3`; feed label read `age 96-999` with no unit. | JSON-LD of `/products/naruto-taekwondo-action-figure`; feed `custom_label_0`. | Misleading audience data. | **FIXED-LOCAL** (`json-ld.ts`, `google-merchant.xml/route.ts`, test). |
| V3 | P3 | Unknown `/products/*`, `/categories/*` return **HTTP 200** (with `noindex, nofollow` and a "Page Not Found" title) — soft 404. | `curl -A Googlebot …/products/does-not-exist-xyz` → 200, robots `noindex, nofollow`. Root cause already proven (Suspense in `(shop)/loading.tsx` flushes before `notFound()`). | Wasted crawl; kept out of index by `noindex`. | **FIXED-LOCAL for `/products/[slug]`, `/categories/[slug]`, `/categories/[slug]/[sub]` (Option B, §8).** Root cause proven by experiment (2026-10-19):** a local prod build with `app/(shop)/loading.tsx` removed returned **404** for all six unknown-slug routes (`/products`, `/categories`, `/categories/x/y`, `/brands`, `/collections`, `/explore/*/*`) and 200 for valid pages. Production is 200 on all six. No code changed. Options and trade-off in §8. |
| V4 | P3 | `Set-Cookie: guest_id` is sent on the sitemap, robots and feed responses. CDN still returns `X-Vercel-Cache: HIT`. | `curl -sI …/sitemaps/products-0.xml` twice. | Cosmetic for crawlers; cookies on static XML are unnecessary. | Open (middleware matcher should skip these paths). |
| V5 | P2 | **Feed descriptions are a template** ("<name> by Generic — available at Khilona Junction."); brand is "Generic" for most items; no `sale_price`, shipping, or `item_group_id`. | `/feed/google-merchant.xml`; `route.ts` `buildItem`. | Likely Merchant Center quality warnings; weak Shopping relevance. | **FIXED-LOCAL (description only):** feed now reads the real description from the detail endpoint (8 parallel, per-product fallback to the template, never fails the feed). Still open: brand is "Generic" for most items, no `item_group_id`, no shipping. `sale_price` deliberately not added: `g:price` equals the PDP selling price. |
| V6 | P2 | Titles in the feed contain irregular whitespace (`Cards   – 55 PCS`), copied from catalog names. | Feed item `black-playing-naruto-cards-55-pcs`. | Cosmetic / dedupe. | **FIXED-LOCAL in the feed**; page `<title>`/metadata not changed. |
| V7 | P3 | Product catalog data gaps: 134/368 without age min; 0 GTIN/MPN observed on sampled items. | API scan. | Limits feed attributes and age landing pages. | Data enrichment (not code). |

## 3. Suspected / unverified

| ID | Item | Why unverified |
|---|---|---|
| S1 | Feed has 366 items vs 368 in sitemap; the two missing are the newest products (created 2026-10-19 ~07:59 UTC; both priced and in stock). Likely ISR staleness (`revalidate = 3600`, CDN `s-maxage=7200`). | Recheck after the next revalidation; if still missing, the cause is in `buildItem`. |
| S2 | Feed price/stock freshness lag of up to ~3 h vs live PDP. | Not measured; Merchant Center "automatic item updates" would mitigate. |
| S3 | Core Web Vitals. Only local lab data exists (Lighthouse mobile, Oct 18: LCP 4.6–9.3 s). No field data. | PSI quota exhausted earlier; CrUX/GSC not connected. |
| S4 | Consent-gated GTM/Meta Pixel and ₹300/₹10 COD policy (commit `1d737f39`). | Not re-tested in a browser this session. |
| S5 | HTML weight: home 658 KB, category 407 KB, PDP 300 KB (RSC payload). | Measured size only; impact on INP/LCP unproven. |
| S6 | Search Console indexation, Merchant Center diagnostics, GA4 ecommerce events, Business Profile. | **BLOCKED**: no access from this environment. |

## 4. What is correct (verified today)

- Canonical, `index, follow` and unique titles on home, `/categories`, `/categories/diecast`, a PDP, `/blog`, `/policies/shipping-policy`.
- Duplicate CMS stubs (`/pages/privacy`) are `noindex, follow` and absent from the sitemap.
- Product JSON-LD: INR price, `InStock`, 4 images, brand, BreadcrumbList; no fake ratings.
- Organization JSON-LD includes a legal name, address, phone and email.

## 5. Top five priorities

1. **V1 FAQ structured-data/blank-answer defect** — fixed locally; deploy + data cleanup.
2. **Feed quality (V5, V6, S1)** — real descriptions, whitespace cleanup, item_group_id, confirm the two missing items.
3. **Soft 404 (V3)** — measure, then scope the loading boundary.
4. **Field data and Merchant/GSC access (S3, S6)** — everything in Phases 7, 8 and 12 depends on it.
5. **Catalog enrichment (V7)** — age, brand, GTIN/MPN; gates age landing pages and feed attributes.

## 6. Local changes (uncommitted)

| File | Change |
|---|---|
| `packages/types/src/product-view.ts` | `repairFaqs()` used by `asFaqs` |
| `apps/web/lib/json-ld.ts` | omit `suggestedMaxAge` for open-ended age |
| `apps/web/app/feed/google-merchant.xml/route.ts` | age label with unit; real descriptions via detail endpoint; title whitespace collapsed |
| `apps/web/lib/__tests__/catalog-pagination.test.ts` | +2 feed tests (description, fallback) |
| `apps/web/lib/__tests__/faq-repair.test.ts` (new) | 7 tests |

Validation: `tsc --noEmit` clean (web, types); web vitest 33 files / 251 tests pass. Production build not run for this change.

## 7. Post-deployment verification

```bash
curl -s https://www.khilonajunction.com/products/naruto-taekwondo-action-figure | grep -o '"acceptedAnswer":{"@type":"Answer","text":""' | wc -l   # expect 0
curl -s https://www.khilonajunction.com/sitemaps/products-0.xml | grep -c "<url>"                                                                    # expect 368+
curl -s https://www.khilonajunction.com/feed/google-merchant.xml | grep -c "<item>"                                                                  # expect == sitemap count
```
Then run the Rich Results Test on two PDPs and trigger "Fetch now" in Merchant Center.

## 8. Soft-404 (V3) options

`(shop)/loading.tsx` was added to stop category taps freezing for ~1.7 s, so removing it trades UX for status codes.

| Option | Effect | Cost |
|---|---|---|
| A. Delete `(shop)/loading.tsx`; keep a skeleton only on leaf routes (`search`, `wishlist`, `compare`) | Real 404s everywhere (proven) | Category/brand/collection/PDP taps lose the instant skeleton |
| B. Per-route gate: `[slug]/layout.tsx` checks existence and calls `notFound()`; `loading.tsx` sits in the same folder (layouts render outside their sibling boundary). Subcategory needs a `(cat)` route group so `loading` does not wrap `[sub]` | Real 404s and instant skeleton | ~5 routes, duplicate lookups (fetch is memoised per render), more files |
| C. Leave as is | URLs are `noindex` with a "Page Not Found" title; Google treats them as soft 404s | Wasted crawls only; catalog is 368 URLs |

Recommendation: C until Search Console shows soft-404 or crawl-budget problems; if a fix is wanted, B for `/products/[slug]` and `/categories/[slug]` first. Measure tap-to-paint before and after.

### Option B implemented (local, not deployed)

- `(shop)/loading.tsx` moved to `(shop)/(listing)/loading.tsx`; brands, collections, compare, explore, search, wishlist and the `/categories` and `/products` index pages moved under `(listing)` (route groups, URLs unchanged, no behaviour change for them).
- `products/[slug]/layout.tsx` and `categories/[slug]/layout.tsx` call `gateProduct`/`gateCategory` (`lib/seo/route-gates.ts`) outside the Suspense boundary: API 404 → slug-history redirect → `notFound()`; other API errors fall through to the page.
- `products/[slug]/loading.tsx` and `categories/[slug]/(cat)/loading.tsx` keep the tap-time skeleton; `[sub]` sits beside `(cat)`, so unknown subcategories 404.
- Local prod build against the live API: unknown product, category and subcategory → **404**; valid PDP/category/subcategory → 200 with identical titles to production; `/categories/Diecast` and `?subcategory=` still 308. Tests: `route-gates.test.ts` (7).
- Still 200 on unknown slugs: `/brands/*`, `/collections/*`, `/explore/*/*` (unchanged).
- **Not measured:** tap-to-paint timing with the new layouts (an unknown cost is one extra memoised API read per request). Check on a Vercel preview before production.

### Pre-deploy checklist for the soft-404 gates

1. **Prefetch timing (not yet measured).** The new `layout.tsx` gates sit above `loading.tsx`, so the server-side prefetch for `/products/[slug]` and `/categories/[slug]` now awaits one memoised API read before it can supply the skeleton. On a Vercel preview, compare tap-to-skeleton and tap-to-content for a category and a PDP against production (Chrome DevTools Performance, mobile throttling, 5 runs each). Roll back the gates if the skeleton is slower than the previous instant paint.
2. After deploy: `curl -s -A Googlebot -o /dev/null -w "%{http_code}" https://www.khilonajunction.com/products/zz-nope` → 404; same for `/categories/zz-nope` and `/categories/diecast/zz-nope`; valid URLs 200; `/categories/Diecast` still 308.
3. Confirm a renamed product still redirects (slug-history redirect now runs in the layout).
