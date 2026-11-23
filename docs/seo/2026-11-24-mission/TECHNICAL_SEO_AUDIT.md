# Technical SEO Audit

**Date:** 24 Nov 2026 · **Deployed commit audited:** `e4756bfd` (API `/v1/health` reports the same) · **Method:** 13 live templates, robots.txt, 8 sitemap files and the Merchant feed fetched one at a time; code read; changes verified on a local production build.

This follows the audit of 22 Nov (`docs/audits/2026-11-codebase-audit/TECHNICAL_SEO_AUDIT.md`). §1 records what happened to each of its findings.

## 1. Status of the 22 Nov findings

| ID | Finding | Status on 24 Nov |
|---|---|---|
| SEO-1 | Regex deleted every "s" from CMS and policy meta descriptions | Fixed and live (Phase 0) |
| SEO-2 | Merchant feed stale: 506 of 749 items | **Resolved live: 749 of 749.** Sale price and extra images added on branch |
| SEO-3 | Inactive products publicly reachable | Fixed and live (Phase 0) |
| SEO-4 | Product edits never refresh the storefront | **Fixed on branch** |
| SEO-5 | Revalidation secret falls back to the JWT signing key | Open. Owner action: set a dedicated `REVALIDATE_SECRET` on both sides |
| SEO-6 | Blog, CMS and policy pages cache "not found" on any API error | **Fixed on branch** |
| SEO-7 | Product page HTML links to no other product | **Fixed on branch** |
| SEO-8 | Product structured data gaps | **Partly fixed on branch**: MRP, free shipping, unsupported `returnFees` removed. `ProductGroup` for variants still open |
| SEO-9 | Child sitemaps rebuilt on every request | **Fixed on branch** |
| SEO-10 | Image alt text missing | Open. Needs a batch vision job (IMAGE_SEO_AUDIT.md) |
| SEO-11 | Admin SEO overrides never read by the storefront | Open. Wire in or remove |
| SEO-12 | Small items | Sitemap-index `lastmod` and the `SearchAction` **fixed on branch**. Still open: two robots metas on the 404 page; `sameAs` empty; page 1 link `href="?"` |

## 2. Live template measurements (24 Nov)

One fetch each, from one machine outside India. Timing is indicative only.

| Template | Status | Title (chars) | Description (chars) | Canonical | Robots | H1 | Cache header |
|---|---|---|---|---|---|---|---|
| `/` | 200 | 45 | 133 | self | default | 1 | cached |
| Product (2 sampled) | 200 | 49, 63 | 127, 126 | self | index, follow | 1 | `s-maxage=60` |
| Category | 200 | 59 | 153 | self | index, follow | 1 | **`private, no-store`** |
| Subcategory | 200 | **71** | 145 | self | index, follow | 1 | **`private, no-store`** |
| Brand | 200 | 52 | 162 | self | index, follow | 1 | cached |
| `/products` | 200 | 59 | 149 | self | index, follow | 1 | `private, no-store` (reads the query; expected) |
| `/blog` | 200 | 23 | **66** | self | index, follow | 1 | cached |
| `/explore` | 200 | 52 | 125 | self | index, follow | 1 | cached |
| Category `?page=2` | 200 | 68 | 153 | self with `?page=2` | index, follow | 1 | dynamic (expected) |
| Category `?sort=price_asc` | 200 | 59 | 153 | base listing | index, follow | 1 | dynamic (expected) |
| Unknown path | **404** | 33 | 97 | none | noindex (two tags) | 1 | — |
| Unknown product | **404** | 33 | 97 | none | noindex (two tags) | 0 | — |

Raw data: `data/templates.json`.

**Sound:** every indexable template has a unique title, description, self-canonical and one H1. Sort URLs canonicalise to the base listing. Unknown URLs return a real 404.

## 3. Crawl and index controls

| Control | Finding |
|---|---|
| robots.txt | Allows products, categories, brands, blog. Blocks cart, checkout, account, auth, preview, wishlist, compare, `/search`, and `sort`, `minPrice`, `maxPrice`, `discount`, `inStock`, `view` parameters. `page`, `brand` and `age` parameters stay crawlable. Sitemap listed |
| Sitemap index | 7 children, all 200 |
| Sitemap contents | pages 17 · categories 66 · brands 10 · collections 4 · explore 19 · blog 21 · products 749 = **886 URLs**, 813 image entries |
| Thin-page gate | Brands, collections, explore pages and subcategories with fewer than 3 products are `noindex` and left out of the sitemap. 10 of 41 brands and 51 of 57 subcategories qualify |
| Host | Apex 308 → `www`; uppercase paths 308 → lowercase; trailing slash removed |
| Duplicate URLs | Facets and sorts canonicalise to the base listing. Legacy `?subcategory=` 308s to the path form |
| Index status | **Unknown.** Needs Search Console (GOOGLE_SEARCH_CONSOLE_REPORT.md). A valid sitemap does not mean pages are indexed |

## 4. Category pages were never cached: root cause and fix

**Symptom (live):** `/categories/{slug}` and `/categories/{slug}/{sub}` answer `Cache-Control: private, no-cache, no-store` with no cache-status header. Every request, including every crawler request, is a full server render plus API calls. These are the most important listing pages on the site.

**Intended design:** the public route reads the query string (sort, filters, page), so it is dynamic. Middleware rewrote query-less requests to a second, cacheable route (`/category-isr/{slug}`).

**Why it never worked on this Next version (15.5.29):** the page handler decides whether a request is cacheable by matching the request's **original** path against the cacheable route's own pattern (`next/dist/build/templates/app-page.js`: `routeModule.match(parsedUrl.pathname, prerenderManifest)`). After a middleware rewrite the original path is still `/categories/x`, which does not match `/category-isr/[slug]`. The page renders correctly but is treated as uncacheable.

**Evidence:**
- Reproduced on a plain `next start` of a production build, so it is not specific to Cloudflare.
- The response carries `x-middleware-rewrite: /category-isr/musical-toy` together with `private, no-store`.
- With Next's cache debugging on, the request reads its data from the fetch cache but never reads or writes a page entry for the route.
- Product pages, which are cacheable at their public path with no rewrite, are cached normally on the same server.

**Fix (on branch):** invert the design.
- `/categories/[slug]` and `/categories/[slug]/[sub]` are now the cached pages. They never read the query string.
- Requests with a rendering parameter (sort, filters, `page`) are rewritten by middleware to `/category-filtered/...`, which renders on demand. The public URL is unchanged.
- Campaign parameters (`utm_*`, `gclid`, `fbclid`, …) and the router's own `_rsc` parameter do not trigger the rewrite, so ad and social traffic and in-app navigation also get the cached page.
- Direct requests to `/category-filtered/...` return 404, so it cannot become a duplicate URL.

**Verification:** see SEO_TEST_REPORT.md §4.

**What stays the same:** URLs, titles, canonicals, content, filters, pagination.

**What to watch after deploy:** a category page is now served from cache for 60 seconds and refreshed in the background after that, or immediately when a category or taxonomy change triggers revalidation. A new product or a price change can therefore take a minute or two to show on a listing. Before, it was always fresh because it was never cached.

## 5. Performance

**Not measured in a way that represents your shoppers.** No field data (CrUX, Search Console Core Web Vitals) is available, the PageSpeed API quota was exhausted in earlier sessions, and a lab run from this machine is not Indian mobile.

What can be stated from the fetches:

| Observation | Value | Note |
|---|---|---|
| Category first byte | 1.0 to 3.1 s per request | Uncached; §4 fixes the cause |
| Product first byte, cache miss | 2.8 to 3.5 s | Cached for 60 s afterwards |
| `categories.xml` | 15.0 s | Fixed: cached for an hour |
| `brands.xml` | 8.6 s | Fixed: cached for an hour |
| Homepage HTML | 590 KB (about 198 KB inline data) | HOMEPAGE_SEO_AUDIT H-4 |
| Category HTML | 406 KB | 40 product cards plus their hydration data |
| Images | `next/image`, lazy below the fold, one high-priority image per page | Good |

Earlier measured work (LCP diagnosis and fixes, 31 Oct) is in `docs/seo-research-2026-10/performance-baseline-and-optimization.md`.

**To measure properly after deploy:** Search Console → Core Web Vitals (mobile), and PageSpeed Insights on one product, one category and the homepage.

## 6. Open technical items

| ID | Priority | Item | Owner |
|---|---|---|---|
| T-1 | P1 | Deploy this branch after review (the category fix is the largest single gain) | You: authorise; me: merge |
| T-2 | P1 | Set a dedicated `REVALIDATE_SECRET` on Railway (API, worker) and on the `khilona-web` Worker (runtime variable). Without a matching secret, product and category revalidation calls are rejected and pages refresh only on their timers | You |
| T-3 | P2 | Subcategory title template runs to 71 characters | Decide with Search Console data |
| T-4 | P2 | `ProductGroup` structured data for multi-variant products | Engineering |
| T-5 | P2 | Admin SEO metadata overrides are stored but never read by the storefront | Wire in or remove |
| T-6 | P3 | 404 page emits two robots meta tags; unknown-product 404 has no H1 | Cosmetic |
| T-7 | P3 | Blog index title "Blog \| Khilona Junction" (23 chars) and a 66-character description | Copy change, hard-coded |
| T-8 | P3 | `/policies/[slug]` and `/collections/[slug]` render on every request | Low traffic; same ISR opt-in would apply |
