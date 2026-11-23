# Technical SEO Audit

**Date:** 22 Nov 2026

**Method:** code review of `apps/web` (App Router) and `apps/api/src/modules/seo`, plus 14 read-only GET requests to `https://www.khilonajunction.com`:
- robots.txt, the sitemap index, 2 child sitemaps
- home page, 1 product page, 1 category page, 1 subcategory page
- an unknown slug, fetched with two different user agents
- 1 policy page
- the Merchant feed
- apex and trailing-slash checks

No search or analytics endpoints were called. Items marked ✅ were re-checked by hand in the code.

**Live catalogue size:** 749 product URLs in `sitemaps/products-0.xml`, 66 category URLs, 7 sitemap children.

---

## 1. What is already done well

These are **already implemented**, with evidence:

| Area | Implementation |
|---|---|
| Dynamic metadata | `buildMetadata` in `apps/web/lib/seo-engine.ts:346-436`, with page-specific builders: `productMeta` (:443), `categoryMeta` (:505), `brandMeta`, `blogMeta`, `pageMeta`, `searchMeta`. Titles are absolute and descriptions are clamped to 160 characters. |
| Thin-page control | `MIN_INDEXABLE_PRODUCTS = 3` (`seo-engine.ts:45`) for brand, collection, explore and subcategory pages. Products and categories can never be noindexed. Search and utility pages are always noindex. |
| Canonicals | Self-canonical on product, category and policy pages. Facet and sort views canonicalise to the base listing. `?page=N` keeps a self canonical plus `rel=next/prev`. The apex domain 308-redirects to www, a trailing slash 308-redirects to none, and middleware forces lowercase. |
| robots.txt | `app/robots.ts` blocks cart, checkout, account, auth, preview, `/search` and price/sort/discount/stock facets. `?page=`, `?brand=` and `?age=` stay crawlable. The live file matches the code. |
| Sitemaps | An index with 7 children (`lib/seo/sitemap.ts`), 1,000 URLs per chunk, image extension, thin-page gate. Errors throw, so ISR keeps the last good file. |
| Structured data | `lib/json-ld.ts`: `OnlineStore` (legal name, GSTIN, address, contact), `WebSite`, `Product` (sku, gtin/mpn only when present, brand, audience age, Offer, `MerchantReturnPolicy`, ratings only when real reviews exist), `BreadcrumbList`, `FAQPage`, `CollectionPage` + `ItemList`, `BlogPosting`. `JsonLd.tsx` escapes `<`. |
| Real 404s | An unknown product returns HTTP 404 for both Chrome and Googlebot (`htmlLimitedBots`, `next.config.ts:74`). Product, category and brand pages now rethrow non-404 errors (the fix for the Oct 30 incident). |
| Redirects | Static redirects in `next.config.ts:136+`. Database-driven 301s via `SlugManagerService.onSlugChange` (`apps/api/src/modules/seo/engines/slug-manager.service.ts:41-70`) and `followLegacyRedirect` (`lib/seo/legacy-redirect.ts:75-88`). |
| Pagination | Category "Load more" is a real `<a href="?page=N">` with `rel=next` (`ProductListingLoadMore.tsx:112,151`). 40 products are server-rendered. |

---

## 2. Defects

| ID | Priority | Defect | Evidence | Fix | Test |
|---|---|---|---|---|---|
| SEO-1 ✅ | **P1** | A broken regex `/s+/g` (should be `/\s+/g`) deletes **every letter "s"** from CMS and policy meta descriptions. This is visible live on `/policies/shipping-policy`. | `apps/web/components/content/CmsPageContent.tsx:39`, `apps/web/components/content/PolicyContent.tsx:23` | Change one character in each file. | Unit test for the description builder |
| SEO-2 | **P1** | The Google Merchant feed is stale: 506 items against 749 products, so 243 products are missing, including the newest. The response is `X-Vercel-Cache: PRERENDER`. Likely cause: each regeneration makes about 750 `getProduct` calls and times out (UNVERIFIED). The feed also has no `sale_price`, `additional_image_link`, `g:shipping` or `item_group_id`, and 0 GTINs. | `apps/web/app/feed/google-merchant.xml/route.ts:57-75,132-142` | Build the feed in the API with one query (or a Redis-cached document), stream it, add the missing attributes, and alert when the item count differs from the sitemap count. | Feed item count equals sitemap count, checked in CI against a fixture |
| SEO-3 ✅ | **P1** | **Draft, archived and unpublished products are publicly reachable** by slug or UUID. The public PDP path filters only `deleted_at`, with no `is_active` or `status` check in the controller, service or web page. Unfinished or unreviewed AI content can therefore be indexed. | `apps/api/src/modules/pim/product-view.assembler.ts:61-73`; `catalog/catalog.service.ts:961,1091`; `apps/web/app/(shop)/products/[slug]/page.tsx` | Return 404 from `getProduct` unless the product is active and published, and use the existing `verifyPreviewToken` for admin previews. | API e2e: draft slug → 404; preview token → 200 |
| SEO-4 ✅ | P2 | **Product edits never revalidate the storefront.** `revalidateStorefrontTags` is called only for taxonomy (`catalog-cache.service.ts:67`) and CMS (`cms-cache-invalidation.service.ts:151`). Price, stock, SEO and AI content changes can take about 5–12 minutes to appear. The comment at `products/[slug]/page.tsx:26-27` claims otherwise. | as cited; `product-lifecycle.events.ts:81-84` | Call `revalidateStorefrontTags(['product:'+slug])` from `ProductLifecycleEvents.emit` (debounced). | Integration test with a mocked revalidate endpoint |
| SEO-5 | P2 | The revalidation secret falls back to `JWT_ACCESS_SECRET` on both sides, so the API's token-signing key has to live on Vercel. Earlier operations notes record storefront revalidation returning 401 because the secrets differ. | `apps/web/app/api/revalidate/route.ts:24`; `apps/api/src/common/storefront-revalidate.ts:25` | Require a dedicated `REVALIDATE_SECRET` on both sides and remove the fallback. | Boot log: "N/4 tags accepted" |
| SEO-6 | P2 | Blog, CMS and policy pages turn **any** API error into a noindex or `notFound()` page, which ISR then caches. This is the same failure class as the Oct 30 product-page incident. | `app/(content)/blog/[slug]/page.tsx:45-46,57-58`; `app/(content)/pages/[slug]/page.tsx:46-47,60-61`; `PolicyContent.tsx:42-43` | Use the `route-gates.ts` pattern: only an API 404 means not found, and everything else is rethrown. | Unit test of the gate |
| SEO-7 | P2 | The product page's server HTML has **0 links to other products**. Related, frequently-bought-together, reviews and Q&A all render client-side in `LazySection`. JSON-LD emits `review` objects that are not in the HTML. | `components/products/pdp/ProductPageLayout.tsx:98-117,146-150`; `products/[slug]/page.tsx:162-167` | Server-render a small "Related toys" link block (8 links) and either server-render reviews or drop review JSON-LD. | HTML snapshot test |
| SEO-8 | P2 | Product JSON-LD gaps: no MRP/strikethrough (`compareAtPrice` is passed but unused, `lib/json-ld.ts:167`), no `shippingDetails` or `priceValidUntil`, one Offer even for multi-variant products (no `ProductGroup`/`hasVariant`), `returnFees: FreeReturn` hard-coded (`:231`), sku falls back to `{slug}-DEFAULT`, and the sampled live product had no brand. | `lib/json-ld.ts` | Add `priceSpecification` (StrikethroughPrice), `OfferShippingDetails` derived from the ₹49/₹300 policy, `ProductGroup` for variants, and a policy-driven `returnFees`. | Rich Results Test against fixtures |
| SEO-9 | P2 | Child sitemaps are rebuilt on almost every request (`MISS`, `Age 0`). `getProducts` is `no-store` (`lib/api-client.ts:98`, `lib/api.ts:75`), and the categories segment makes 1 + 15 + about 51 API calls (`lib/seo/sitemap.ts:166-207`). | as cited | Give sitemap fetches `next.revalidate` and tags, or build the segments in the API. | Header check after deploy |
| SEO-10 | P2 | Image SEO: stored alt text is missing on almost all images (the register records 1,978 of 1,982), so rendered alt falls back to the product name. Thumbnails use `alt=""`. Images are served from `pub-*.r2.dev` with no branded domain, and one homepage tile hot-links `m.media-amazon.com`. The sitemap image extension lists the thumbnail only. | `ProductGallery.tsx:225,304-322`; register P2-5/P2-6 | Run the image pipeline in AUTOMATION_ROADMAP. Serve images from an `images.` subdomain and replace the Amazon image. | Alt coverage KPI ≥ 95% |
| SEO-11 | P3 | Admin SEO overrides served by `GET seo/metadata` are never read by the storefront, and `resolveCanonical` always returns the generated URL. | `apps/api/src/modules/seo/seo.controller.ts:27`; `apps/web/lib/api.ts:930-950`; `lib/seo-engine.ts:318-341` | Either wire them in or delete them. Do not keep code that looks like it works. | — |
| SEO-12 | P3 | Smaller issues: sitemap-index `lastmod` is the render time; the 404 page has two robots metas; `SearchAction` targets the disallowed `/search`; `sameAs` is empty (`NEXT_PUBLIC_SOCIAL_PROFILES` unset); category copy says "Toy Junction"; page 1 renders `href="?"`. | `lib/seo/sitemap.ts`, `app/not-found.tsx:17`, `lib/json-ld.ts:28-34`, `lib/plp-pagination.ts:31` | Cleanup | — |

---

## 3. Indexing controls and duplicate URLs

- **Duplicate-URL protection is good:**
  - lowercase 308s;
  - legacy `?subcategory=` URLs 308 to path form;
  - `/category/:slug` and `/explore/categories/:slug` redirect to `/categories/:slug`;
  - direct `/category-isr/*` requests return 404;
  - facet canonicals.
- **Remaining duplicate risks:**
  - The same product is reachable by UUID through the API. The storefront only links slugs, so this risk is low.
  - `uq_products_slug` is case-sensitive (DATABASE_AUDIT DB-7).
- **Orphan pages:** draft and unpublished products are not in the sitemap but are reachable (SEO-3).

---

## 4. Search Console and GA4

- **No Google Search Console, GA4 Data API, Indexing API or Merchant API integration exists** (grep for `googleapis`, `searchconsole` and `analyticsdata` finds nothing).
- **Client side:** GTM `GTM-TBS6L6VM` loads only after consent, in "basic" Consent Mode (`lib/analytics/consent-bootstrap.ts:54-74`).
  - Events pushed: `view_item`, `search`, `add_to_cart`, `begin_checkout`, `add_payment_info`, `purchase`.
  - **Missing events:** `view_item_list`, `select_item`, `remove_from_cart`, `view_cart`, `add_shipping_info`, `add_to_wishlist`.
- The monitoring and intelligence design for GSC/GA4 is in AUTOMATION_ROADMAP §5. It needs a Google Cloud service account with read-only access, which only you can create.

---

## 5. Proposed automated SEO monitor

This is a deterministic job, not an AI job. It runs daily on the worker and posts results to the SEO control center (`seo-control-center.service.ts`).

| Check | Source | Severity rule |
|---|---|---|
| Missing or duplicate titles and meta descriptions | `product_seo` + rendered HTML sample | Missing on a published product = high |
| Canonical not self or not www | Rendered HTML of N sampled URLs | High |
| Broken internal links and images | Crawl of the sitemap URLs, 2-way concurrency, render-key header | 404 on a published product = critical |
| Invalid JSON-LD | Parse every `application/ld+json` block and validate required Product/Offer fields | High |
| Sitemap vs DB vs feed counts | Counts from the three sources | More than 1% difference = high (this would have caught SEO-2) |
| robots.txt and noindex mistakes | robots.txt diff against the last version; noindex on any product or category | Critical |
| Availability mismatch | JSON-LD `availability` vs inventory | Medium |
| Collection quality | Product count < 3 while indexable, or missing intro copy | Low |

The crawl must use the `STOREFRONT_RENDER_KEY` path and low concurrency. A burst crawl previously caused ISR to cache "Product Not Found" pages.
