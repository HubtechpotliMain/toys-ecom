# Khilona Junction — SEO & Growth Audit, 2026-10-18

Status labels: **VERIFIED** (fixed and proven) · **IMPLEMENTED** (code done, not yet verified in production) · **APPROVAL** (needs owner sign-off) · **BLOCKED** (missing access) · **NOT RECOMMENDED**.

## 1. Executive summary

- **P0, fixed: Google could not find your products through the sitemap or Shopping.** `/sitemaps/products-0.xml` listed **0 of 342 products**, and `/feed/google-merchant.xml` contained **0 items**. Both ask the API for 200 products per page. Since commit `404c23f` on 2026-09-04, the API rejects anything above 100 with HTTP 400, and both callers silently swallowed that error. So from about 4 Sept, products could only be discovered through internal links, and Merchant Center's fetches returned an empty catalog. After the fix, a local production build against the live API serves **342 sitemap URLs and 342 feed items**. It reaches the live site only once deployed.
- The crawler that should have caught this (`seo:validate`) passed, because an empty sitemap is still valid XML. It now fails on any empty child sitemap or empty Merchant feed.
- The remaining items are improvements, not breakages: cannibalising page pairs, catalog data gaps (no image alt text, no GTINs, 38% of products without age data), zero reviews, and a soft-404 behaviour that is mitigated by `noindex`.

## 2. Architecture & baseline

| Area | Finding |
|---|---|
| Stack | pnpm + Turbo monorepo: `apps/web` (Next 15.5.23, React 19, App Router, TS, Vercel); `apps/api` (NestJS, Railway, Drizzle/Postgres, Redis); `apps/admin`; `apps/mobile` (Expo) |
| Rendering | PDP, blog and CMS pages are ISR (`revalidate = 60`, empty `generateStaticParams`); listings render on demand; `(shop)/loading.tsx` streams a skeleton |
| SEO plumbing | `lib/seo-engine.ts` (metadata, thin-listing gate `MIN_INDEXABLE_PRODUCTS`); `lib/seo/sitemap.ts` (sitemap index + per-entity children); `lib/json-ld.ts`; `htmlLimitedBots` in `next.config.ts`; slug history → redirects |
| Baseline (before changes) | prod crawl: 119 pages, 10 errors, 57 warnings (`crawl-prod.txt`). The web test suite was not run before the edits; its post-change result is below. API, admin and mobile suites were not run (none of their code changed). |
| After changes | `tsc` clean; vitest **28 files / 203 tests pass**; ESLint clean on changed files; `next build` succeeds |
| Tooling missing this session | Search Console, GA4 and Merchant Center are not connected (BLOCKED). Playwright, claude-flow, Serena and other MCP servers failed to connect. The GitHub connector needs auth. Web search is US-based, so SERPs are not geo-verified for India. |

## 3. Crawl & URL inventory

- `crawl-prod.json` / `crawl-prod.txt`: every URL in the live sitemap (116) plus probes for search pages and unknown slugs. Per URL it records status, canonical, robots, title, description, H1, JSON-LD types, image alt and internal-link count.
- **Coverage gap:** the live crawl could not include products because the live sitemap had none. The fixed local build discovers **458 URLs** (116 + 342 products). Rerun `pnpm --filter @repo/web seo:validate:prod -- --max 600 --json …` after deploying for a full production product crawl.
- `catalog-audit.csv/json`: all 342 products checked field by field against the API.

## 4. Technical SEO issue register

| # | Sev | Issue | Evidence | Fix | Status |
|---|---|---|---|---|---|
| T1 | P0 | Product sitemap empty | live `products-0.xml` = 0 `<url>`; API `limit=200` → 400 `limit must not be greater than 100` | `API_MAX_PAGE_SIZE = 100`; runtime fetch errors throw, so ISR keeps the last good file (`lib/seo/sitemap.ts`) | VERIFIED locally (342 URLs); deploy pending |
| T2 | P0 | Merchant feed empty | live feed 0 `<item>` | same page-size fix. On any fetch failure, or when the 50-page cap (5,000 products) is hit, the route throws instead of serving a truncated feed that Merchant Center would treat as the whole catalog. At runtime ISR keeps the last good file; at build time the deploy fails and the previous deployment stays live (`app/feed/google-merchant.xml/route.ts`). | VERIFIED locally (342 items) |
| T3 | P1 | Validator blind to empty sitemaps and feeds | 116-URL crawl reported no error | `seo-validate.mjs` fails on 0-URL child sitemaps and a 0-item feed; sitemap errors now count under `--strict` | VERIFIED (prod run flags both) |
| T4 | P2 | Duplicate policy pages | `/pages/privacy`, `/pages/refund`, `/pages/shipping-policy`, `/pages/terms` are 27–48-character CMS stubs that duplicate `/policies/*`, with duplicate titles, and they were listed in the sitemap | excluded from sitemap; `noindex, follow` (`pages/[slug]/page.tsx`) | VERIFIED on local prod build (absent from pages.xml; `noindex, follow`) |
| T5 | P2 | Homepage has no `og:image` | crawl `og-image-missing`; page `openGraph` replaces the layout's | restate OG/Twitter image (`app/(shop)/page.tsx`) | VERIFIED on local prod build |
| T6 | P2 | Unbranded products lack `identifier_exists` | 4 products have an empty brand and get neither tag | always emit `identifier_exists=no` when there is no GTIN and no MPN | VERIFIED (unit test + 342/342 items on local build) |
| T7 | P3 | Soft 404: unknown `/products/*`, `/categories/*` and `/brands/*` return 200 (with `noindex`) | Googlebot UA gets 200; the HTML contains the `(shop)/loading.tsx` skeleton (`aria-busy`), so the Suspense boundary flushes before `notFound()`. Blog, which has no such boundary, returns 404. | **Deferred:** `noindex` already keeps these out of the index. The fix is to scope `loading.tsx` to listing routes only (for example a `(listing)` route group), which loses the PDP navigation skeleton. Measure navigation with and without it before changing. | NOT CHANGED, root cause proven |
| T8 | P3 | 50 titles over 65 characters | crawl | Google truncates by pixel width, not character count; tackle only on pages with Search Console CTR data | Needs Search Console |
| T9 | — | Production SEO endpoints returning 500 (Sept memory) | not re-verified this run | — | recheck |

## 5. Catalog & product SEO (`catalog-audit.md`)

342 products, all in stock and all with descriptions; none have duplicate or near-duplicate descriptions.

**Gaps:**
- Image alt text: 1,408 of 1,412 images have none. The storefront falls back to the product name, so the rendered pages are acceptable; this is P3 data hygiene.
- GTIN, MPN, weight and dimensions: missing on every product (0%).
- Age range: 61.7% have it.
- Material: 41.5% have it.
- Manufacturer: 4.7% have it.
- Brand: 36 products are "Generic" and 4 have an empty brand.

**Bestseller badge:** the list API sets `flags.bestSeller = isFeatured` (`apps/api/.../catalog.repository.ts:886`), and cards show a "Bestseller" badge for every featured product (`components/products/card/types.ts:75`). The database has no separate best-seller field, because writes fold `bestSeller` into `isFeatured`. **APPROVAL:** either rename the badge to "Featured" or derive best sellers from order data.

**Content pipeline:** `pnpm --filter @repo/web catalog:audit` regenerates the audit. Enrichment, including AI-assisted drafts, must follow: source facts → draft → `catalog:audit` checks → preview → owner approval → staged publication. **No bulk description rewrites without a database backup** (`pnpm ops:backup`).

## 6. Keyword-to-URL map & competitors

See `keyword-url-map.csv` (38 queries) and `competitor-research.md`, with sources and FACT/ESTIMATE/HYPOTHESIS labels. **No search volumes were measured, and none were invented.** Main conclusions:

- Marketplaces (FirstCry, Amazon.in, Flipkart, Hamleys) own the head terms. KJ's realistic openings are long-tail, gift and age queries, and diecast (34 SKUs, 22 with scale data), where collector searches surface forums rather than retailer pages.
- **Cannibalising pairs (APPROVAL, canonical/noindex changes):**
  - `/categories/stem-toys` ↔ `/explore/interest/stem`
  - `/categories/building-construction` ↔ `/explore/interest/building-blocks`
  - `/categories/remote-control-rc` ↔ `/collections/remote-control-rc-toys`, plus two RC blog posts

  Recommendation: keep the category as the owner. The platform already supports a category canonicalising to an explore page (`exploreCanonicalPath`); the reverse direction needs a small code change or an admin setting.
- `/explore/occasion/return-gifts` has 9 products, but 62 products cost ₹299 or less. Merchandising (admin) can fill it with no code change.
- **Timing:** Diwali is early November, so refresh `/blog/diwali-gifts-toys-for-kids` now with in-stock product links.
- Do not build pages for Hot Wheels or other brand queries (0 SKUs), deity or festival categories (4 SKUs), or magnetic tiles (3 SKUs).

## 7. Schema & Merchant Center

- Product JSON-LD on 5 sampled PDPs: price, INR currency and availability match the API.
- No `aggregateRating` or `review` is emitted, which is correct because there are 0 reviews.
- `hasMerchantReturnPolicy` is present.
- **Missing:** `shippingDetails` and `gtin`. Shipping rates are dynamic (the free-shipping threshold comes from the API; carrier rates from Shiprocket), so I did not hard-code `OfferShippingDetails`. Add it once the owner confirms a fixed rate table, or configure shipping in Merchant Center instead.
- **Feed follow-ups (P2):**
  - Use the real product description instead of the "name by brand" template, which needs the detail API.
  - Add `item_group_id` and per-variant items: 141 products have variants, 15 of them at different prices.
  - Confirm Merchant Center diagnostics after deploy (BLOCKED: no account access).

## 8. Performance & conversion

Details are in `performance-cro.md`. There is **no field data**: PageSpeed Insights returned 429 (quota exhausted), and CrUX needs an API key or Search Console. The numbers below are one local Lighthouse 12 mobile run per page, so treat them as diagnostic, not as targets.

| Page | Score | LCP | TBT |
|---|---|---|---|
| Home | 43 | 5.9 s | 5.3 s |
| /products | 49 | 5.3 s | 3.7 s |
| Category | 54 | 5.5 s | 1.4 s |
| PDP | 53 | 4.6 s | 2.1 s |
| Cart | 43 | 9.3 s | 2.0 s |

The main cost is main-thread JavaScript, not the server (TTFB 0.28–0.65 s from India).

**Needs owner approval (affects analytics, legal or merchandising):**
1. **P1 — card delivery claims are inaccurate.** In-stock cards default to "Ships Tomorrow · Free" (`components/products/card/types.ts:150-153`). The live free-shipping threshold is ₹200, and products start at ₹99, so a single cheap item is shown as free when it isn't. Show "Free delivery" only when the price is at or above the threshold, and only claim a dispatch time the operation actually meets.
2. **P1 — GTM and Meta Pixel load before consent** (`app/layout.tsx:107`), and the cookie banner's choice isn't passed on (`CookieConsentBanner.tsx:57-72`). This is a privacy gap and also the largest main-thread cost (~780 KiB, up to 2.5 s blocking). Fix by wiring Consent Mode / consent-gated loading. Analytics totals will change, so baseline them first.
3. **P1 — search relevance:** for "car", the first real car appears at position 10. Fix in the API search ranking.
4. **P2 — PDP:**
   - Auto-show the delivery ETA for the saved pincode.
   - Show COD availability near the buy buttons.
   - Label the struck-through price "MRP".
5. **P2 — framer-motion** is pulled into every product card and the mobile nav. Replace it with CSS transitions where only simple motion is used.
6. **P2 — category brand filter** lists about 32 brands even when the category has 2. Facet it on the products actually in the category.

Run each as an experiment with a stated metric (add-to-cart rate, search-to-PDP CTR, mobile conversion rate), not as an assumed win.

## 9. Code changes (uncommitted, on `main` working tree)

| File | Change |
|---|---|
| `apps/web/lib/seo/sitemap.ts` | `API_MAX_PAGE_SIZE`, `shouldThrowOnFetchError()`, policy-stub exclusion |
| `apps/web/app/feed/google-merchant.xml/route.ts` | page size, fail-loud, `identifier_exists` |
| `apps/web/app/(content)/pages/[slug]/page.tsx` | noindex policy stubs |
| `apps/web/app/(shop)/page.tsx` | OG/Twitter image |
| `apps/web/scripts/seo-validate.mjs` | empty sitemap/feed detection |
| `apps/web/scripts/catalog-audit.mjs` (new) | catalog quality report |
| `apps/web/lib/__tests__/catalog-pagination.test.ts` (new) | 7 regression tests (sitemap and feed pagination, fail-loud behaviour, page cap, identifier_exists, policy-stub exclusion); the pagination ones fail on the old code |
| `apps/web/package.json` | `catalog:audit` script |
| `.claude/launch.json` | `web-audit` local prod-build preview config |

### Independent review

The adversarial reviewer's verdicts on the four changes were CONFIRMED, with no blockers.

- **Checked against Next 15.5.23 source:**
  - `NEXT_PHASE` reaches build workers (`next/dist/build/index.js:1002`, `lib/worker.js:72`).
  - A failed ISR revalidation keeps serving the stale entry (`server/response-cache/index.js:286-297`).
- **Acted on:**
  - The feed's silent 5,000-product truncation now throws.
  - The build-time empty-feed fallback was removed.
  - Tests added for the page cap and for excluding policy stubs.
- **Open (P3):** `countProducts()` and the non-product sitemap segments still return empty on API failure. The index degrades to one product chunk, so no URLs are lost, but those segments can briefly empty out.

## 10. Deployment & rollback

1. Review the diff, then commit and push to `main`. Vercel deploys automatically. **Owner approval is required: this is a production deploy.**
2. After the deploy:
   - `curl -s https://www.khilonajunction.com/sitemaps/products-0.xml | grep -c "<url>"` should return about 342.
   - `curl -s https://www.khilonajunction.com/feed/google-merchant.xml | grep -c "<item>"` should return about 342.
   - The CDN may serve the old empty file for up to an hour (`s-maxage=3600`). Redeploying purges it.
3. `pnpm --filter @repo/web seo:validate:prod -- --strict` should report no `sitemap-error` or `merchant-feed` errors.
4. In Search Console, resubmit `https://www.khilonajunction.com/sitemap.xml`. In Merchant Center, trigger "Fetch now" on the feed.
5. **Rollback:** revert the commit. All changes are stateless (no database or URL changes).

## 11. 30 / 60 / 90-day roadmap

**Days 0–30 (indexation and trust):**
- Deploy T1–T6.
- Connect Search Console and Merchant Center and resubmit.
- Owner decisions: cannibalisation pairs, Bestseller badge, card "Free" delivery claim, consent-gating GTM and Meta, unpublish the 4 CMS policy stubs.
- Fix search ranking.
- Refresh the Diwali content.
- Fill the return-gifts page.
- Start post-purchase review requests, which are real reviews only.
- KPIs: indexed product pages (Search Console), approved Merchant Center items.

**Days 31–60 (catalog depth):**
- Backfill age data for 131 products.
- Add material and diecast scale attributes.
- Fix the 4 empty brands.
- Feed: add `item_group_id`, variants and real descriptions.
- One age-band gift guide.
- PR outreach from `competitor-research.md`.
- KPIs: non-brand impressions and clicks on category, age and gift pages.

**Days 61–90 (conversion and scale):**
- Run A/B tests from `performance-cro.md`.
- Revisit the soft-404 / loading boundary with measurements.
- Use Search Console data for title and CTR work.
- Expand into categories where catalog depth now supports pages.
- KPIs: organic sessions → orders, organic revenue (needs verified GA4 e-commerce tracking).

## 12. Blockers / access needed

- **Google Search Console:** add the property and share an export or API access. Needed for queries, CTR and indexing reports.
- **GA4:** confirm e-commerce events (`purchase` with value) before trusting organic revenue figures.
- **Merchant Center:** needed for diagnostics and disapprovals after the feed is restored.
- **India-located rank checks:** needed to validate the keyword map; current SERP data comes from a US-based search tool.
- **Failed MCP servers** (Playwright, claude-flow and others): reconnect to enable browser E2E and Lighthouse automation from this tool.
