# Technical SEO audit (live crawl 2026-10-30)

Method: every URL in the live sitemap index (601 URLs) was fetched once at 6-way concurrency with a self-identifying user agent. Each fetch recorded status, canonical, robots meta, title, description, H1, JSON-LD types, images and cache state. Unknown-URL probes were run separately, with both a Googlebot and a desktop Chrome user agent. Raw rows: `crawl-indexability-audit.csv`. Scripts and raw JSON live in the session scratchpad and are not committed.

## A. Crawlability

| Check | Result | Status |
|---|---|---|
| robots.txt | 200. Allows `/`; disallows cart, checkout, account, auth, search, compare, wishlist, smart-collections, assistant, `/api/`, `/_next/data/` and sort/price/filter parameters. Declares `Sitemap:` and `Host:` (Host is ignored by Google; harmless). | OK |
| Sitemap index | 7 children: pages 17, categories 62, brands 1, collections 4, explore 19, blog 15, products-0 483 = **601 URLs** | OK |
| Product sitemap vs catalogue | 483 sitemap URLs = 483 feed items = API `total: 483`; 0 duplicate `<loc>`; 0 feed links missing from the sitemap | **Fixed since Oct 18 (was 0)** |
| Pagination to API | `API_MAX_PAGE_SIZE = 100` in `lib/seo/sitemap.ts`; the feed pages at 100 and throws on overflow or failure | OK |
| Status codes of sitemap URLs | 601 × 200, no redirects listed | OK |
| www / non-www, trailing slash | canonical host `https://www.khilonajunction.com`; every present canonical is self-referencing (0 mismatches) | OK |
| Parameter traps | sort/price/discount/inStock/view parameters are disallowed in robots.txt | OK |
| Response time (HTML, measured from this workstation) | p50 486 ms, p90 645 ms, max 3.5 s | OK |
| HTML size | p50 279 KB, max 604 KB (homepage, RSC payload) | Watch |

## B. Indexability

| Finding | Evidence | Severity | Status |
|---|---|---|---|
| **97 live products served "Product Not Found" (noindex, no H1, no canonical, HTTP 200)** | 97 of 483 product URLs in the crawl. The API returned all 97 products correctly when called directly. The pages were ISR-cached (`x-vercel-cache: STALE`, age about 60 s) and healed only after a later request triggered revalidation. A serial re-check 15 minutes later still served 92 broken pages on first hit. | **P0** | **Fixed in code** (see below), not deployed |
| Unknown `/explore/[type]/[slug]` returned 200 (soft 404) | e.g. `/explore/occasion/not-real-zz9` and `/explore/not-real-type/x` → 200 "Page Not Found", noindex, even for Googlebot | P2 | **Fixed in code**, not deployed |
| Unknown products, categories, brands, blog posts, collections, age and policy pages | 404 | — | OK (fixed in Oct) |
| `/explore/smart-collections/<unknown>` | 200 | P3 | Not changed: robots-disallowed, so crawlers do not fetch it |
| Sitemap URLs carrying noindex | 98 = the 97 transient product failures + `/categories/collectibles/toy-cameras` (thin-page gate) | P2 | Thin-page gate entries should drop out of the sitemap, or the page should get products |
| Thin-page gate | interest/occasion/trending pages with too few products are `noindex,follow` (`MIN_INDEXABLE_PRODUCTS`) | — | Working as designed |

### Root cause of the 97 broken product pages

1. Every storefront server render calls the API from a handful of shared Vercel egress IPs.
2. The API's global throttler (`AppThrottlerGuard`, 300 requests/min) keys anonymous traffic by IP. All renders from one Vercel IP therefore share one bucket. A crawl burst (mine; Googlebot's is similar) exhausts it, and the API answers 429.
3. `products/[slug]/page.tsx` turned **any** API error into `notFound()`, and `generateMetadata` into `fallbackMeta('Product Not Found')` (noindex). The product's `layout.tsx` gate deliberately ignored non-404 errors. The page runs under `loading.tsx`, so the not-found UI streamed with HTTP 200.
4. ISR cached that result and served it as STALE to the next visitor, until a later request revalidated it successfully.

The 429 is inferred, not observed: Vercel function logs were not available. The evidence is that failures appeared only under concurrency, the API was healthy throughout, a serial re-render fixed every page, and the 300/min per-IP limit was confirmed via `x-ratelimit-*` headers.

**Fix (two independent layers):**

- **Storefront** (`app/(shop)/products/[slug]/page.tsx`, `brands/[slug]/page.tsx`, `explore/[type]/[slug]/page.tsx`, `lib/seo/route-gates.ts`): only an API 404 means "not found". Any other failure is rethrown. Before streaming, that is a real 5xx, which crawlers retry. During ISR revalidation, Next keeps serving the last good page. Tests: `lib/__tests__/route-gates.test.ts` (12).
- **API + storefront, opt-in** (`STOREFRONT_RENDER_KEY`): server-side catalogue **GET** requests carry `X-Storefront-Render-Key`, and `AppThrottlerGuard` exempts them. Writes (the login server action's OTP sends) and `/admin` routes are never exempt, on either side. The key is not `NEXT_PUBLIC`, so it never reaches a browser. Inert until the same ≥32-character secret is set in Vercel (web) and Railway (API). Tests: `apps/api/test/throttle-tracker.spec.ts` (+4), `apps/web/lib/__tests__/api-client-render-key.test.ts` (4).

### Soft-404 on explore pages

`explore/[type]/[slug]` lived inside the `(listing)` route group, whose `loading.tsx` wraps every descendant layout. A gate there would still have streamed 200 first. The route moved to `app/(shop)/explore/[type]/[slug]/` (URL unchanged) with its own `layout.tsx` gate (`gateExploreLanding`) and its own `loading.tsx` below the gate. This is the same pattern the October fix used for products and categories.

## C. Rendering

Product, category, explore and blog content, metadata, JSON-LD and internal links are present in the server HTML (crawl parsed them without JavaScript). Mobile: no horizontal overflow on home, product, category or explore at 412 px (`document.scrollingElement.scrollWidth`).

## D. On-page signals (sitemap URLs)

| Signal | Result |
|---|---|
| Missing titles / descriptions | 0 / 0 |
| Titles > 65 characters | 38 (mostly category/explore titles with the brand suffix; Google truncates by pixel width, so act only where Search Console shows low CTR) |
| Duplicate titles | none, apart from the 97 transient "Product Not Found" pages |
| H1 count ≠ 1 | only the 97 transient pages (0 H1) |
| `<img>` without an `alt` attribute in the rendered HTML | 3,140 tags on 387 pages. Mostly decorative, lazy and card images; product galleries fall back to the product name. Data side: 1,978 of 1,982 catalogue images have no stored alt text. |
| JSON-LD | OnlineStore + WebSite site-wide; Product + BreadcrumbList + FAQPage on 386 product pages (all that rendered); CollectionPage + BreadcrumbList on categories, collections and the brand; FAQPage on explore pages; BlogPosting on 15 posts. No invalid JSON blocks. |

## E. Previously reported defects re-checked

| Defect | Re-check result |
|---|---|
| Sitemap/feed requested 200 per page against a 100 cap → empty sitemap and feed | **Resolved live**: 483 / 483 / 483 |
| Failed API request silently produced an empty sitemap | Resolved in code: runtime fetch failure throws; `seo-validate` fails on 0-URL children or a 0-item feed |
| New products discoverable | Feed and sitemap match the API total today. The ISR feed can lag new products by about 1–2 h (Next data cache; known). |
| Soft 404 for unknown products/categories | Resolved live (404) |
| Soft 404 for unknown explore pages | Still live; fixed in code this session |

## F. Recommended next technical actions

1. Deploy the storefront fix and set `STOREFRONT_RENDER_KEY` on both services. Afterwards, re-run the crawl at the same concurrency and expect 0 "Product Not Found".
2. Drop noindexed thin pages from the sitemap (or fill them). Today only one does this.
3. Add an uptime/regression check that fetches 20 random product URLs and fails on "Product Not Found" or a missing `Product` JSON-LD.
