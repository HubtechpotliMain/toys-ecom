# SEO Implementation Report

> **Update, 24 Nov 2026 (later the same day).** The four commits described here were approved, merged to `main` on both repositories and deployed at 02:20 UTC (`5a7a0f82`). Post-deploy checks on the live site passed. Phase 2 work is on the same branch, not yet deployed. Phase 2 is recorded in `../SEO_IMPLEMENTATION_REPORT.md`.

**Date:** 24 Nov 2026 · **Branch:** `claude/seo-mission-nov24` · **Base:** `e4756bfd` (the deployed commit) · **State:** committed locally. **Not pushed. Not deployed. No production data changed.**

Every change is code. No product, price, stock, order, customer or CMS record was written. No migration was added. No URL changed.

## 1. Changes by area

### Storefront (`apps/web`)

| # | Change | Files | Why | Reversible by |
|---|---|---|---|---|
| W-1 | Server-rendered "More toys to explore" block on product pages: up to 3 listing links and up to 8 related-product links, from data already in the page payload | `components/products/pdp/ProductRelatedLinks.tsx` (new), `lib/product-view/related-links.ts` (new), `components/products/pdp/ProductPageLayout.tsx` | Product page HTML linked to no other product | Removing one line in the layout |
| W-2 | Product structured data: struck-through MRP when higher than the price; free delivery only when the product alone reaches the free-shipping value; `returnFees: FreeReturn` removed | `lib/json-ld.ts`, `app/(shop)/products/[slug]/page.tsx` | Markup now says what the page shows and nothing more | Reverting the file |
| W-3 | WebSite structured data no longer declares a `SearchAction` on `/search` | `lib/json-ld.ts` | `/search` is robots-blocked and noindexed | Reverting the block |
| W-4 | Child sitemaps opt into ISR; the index stops stamping the render time as `lastmod` | `app/sitemaps/[name]/route.ts`, `lib/seo/sitemap.ts` | Sitemaps were rebuilt on every request (15 s for categories) and reported a false "changed now" | Reverting two files |
| W-5 | Blog, CMS and policy pages rethrow transient API errors instead of rendering "not found" | `lib/seo/api-miss.ts` (new), `app/(content)/blog/[slug]/page.tsx`, `app/(content)/pages/[slug]/page.tsx`, `components/content/PolicyContent.tsx` | Same failure class as the 30 Oct incident, where a crawl burst cached "not found" for live pages | Reverting four files |
| W-6 | Merchant feed: `g:sale_price` with MRP as `g:price` when a higher MRP exists; up to 10 `g:additional_image_link` | `app/feed/google-merchant.xml/route.ts`, `lib/seo/merchant-feed.ts` (new) | Google received one image and no sale price | Reverting two files |
| W-7 | **Category routing inverted:** `/categories/[slug]` and `/categories/[slug]/[sub]` are the cached pages; filtered, sorted and paginated requests are rewritten to `/category-filtered/...` | `app/(shop)/categories/[slug]/page.tsx`, `…/[sub]/page.tsx`, `app/(shop)/category-filtered/**` (moved), `middleware.ts`, `lib/__tests__/middleware-category-routing.test.ts` | Category pages were never cached (TECHNICAL_SEO_AUDIT §4) | Reverting one commit |

### API (`apps/api`)

| # | Change | Files | Why |
|---|---|---|---|
| A-1 | Every product write schedules a debounced storefront revalidation for that product | `src/common/storefront-product-revalidator.ts` (new), `src/modules/catalog/catalog-cache.service.ts`, `src/modules/catalog/catalog.service.ts`, `src/modules/pim/product-lifecycle.events.ts` | Price, stock, SEO and content edits waited out a 300 s cache |
| A-2 | SEO control center: catalogue-fact findings (gallery alt text, age, placeholder brand, GTIN/MPN, image count, category copy); Claude counted as a live provider | `src/modules/seo/engines/seo-control-center.service.ts` | The biggest SEO gaps are missing facts, and the page did not show them |

### Admin (`apps/admin`)

| # | Change | Files |
|---|---|---|
| D-1 | SEO page shows Claude status, model and spend cap; category findings link to the category, not to a product URL | `components/seo/control-center-panel.tsx` |

### Tests added

| File | Tests |
|---|---|
| `apps/web/lib/__tests__/seo-mission-nov24.test.ts` | 16 |
| `apps/web/lib/__tests__/middleware-category-routing.test.ts` | 13 (replaces the 8 tests of the old routing) |
| `apps/api/test/storefront-product-revalidator.spec.ts` | 6 |
| `apps/api/test/seo-control-center.spec.ts` | 3 added |
| `apps/api/test/pim-lifecycle-cache.spec.ts` | 2 assertions updated for the new call signature |

## 2. Commits on the branch

Run `git log --oneline e4756bfd..claude/seo-mission-nov24` for the exact list. In order:

1. Crawlable related links on product pages, accurate offer schema, cached sitemaps (W-1 to W-5).
2. Storefront refresh on product edits, richer Merchant feed, catalogue-fact findings (A-1, A-2, D-1, W-6).
3. Category pages cached at their public path (W-7).
4. Audit reports (this folder).

## 3. Deliberately not changed

| Item | Reason |
|---|---|
| Product titles, meta descriptions, H1s, descriptions | Present, unique and in range on the sample. No evidence supports rewriting them |
| Homepage title and description | No Search Console data on how the current ones perform. Replacement text is in HOMEPAGE_SEO_AUDIT.md |
| Category copy | 13 of 15 are adequate. The two weak ones need a structural decision first |
| Any URL or slug | No redirect need was found |
| Any database row or schema | Out of scope without explicit approval; no production database access |
| Seed brands and wrong brand or category assignments | Listed in the approval queue |
| Image files | Never altered |
| robots.txt | Correct as is |
| Shared `main` checkout | Another session's uncommitted work is there |

## 4. What deploying this branch does

- **Storefront Worker (`khilona-web`):** new build. Category pages begin to be cached; product pages gain the link block and corrected markup; sitemaps cache; the feed gains attributes.
- **API on Railway:** restarts (a merge to `main` triggers it). No migration runs for this branch. Product writes start calling the storefront's revalidate endpoint.
- **Admin Worker:** new build with the extra SEO panel lines.

## 5. Checks to run right after deploy

1. `curl -sI https://www.khilonajunction.com/categories/remote-control-rc` twice: expect an `s-maxage` value (60 on the local build) and the cache status going MISS → HIT. No `private, no-store`.
2. `curl -sI "https://www.khilonajunction.com/categories/remote-control-rc?sort=price_asc"`: still dynamic. Correct.
3. `curl -sI https://www.khilonajunction.com/category-filtered/remote-control-rc`: 404.
4. View source of any product page: a `nav` labelled "Related toys and categories" with about 10 links.
5. `https://www.khilonajunction.com/sitemaps/categories.xml` twice: the second answer is immediate.
6. The Merchant feed contains `<g:sale_price>` and `<g:additional_image_link>`; item count still 749.
7. Google Rich Results Test on two product URLs.
8. Edit a product's meta description in admin, wait 10 seconds, reload the product page: the change is visible. If not, the revalidation secret does not match (TECHNICAL_SEO_AUDIT T-2); the API boot log line "Storefront revalidation on boot: N/4 tags accepted" tells you.
9. `pnpm --filter @repo/web seo:validate:prod`.

## 6. Rollback

`git revert` the merge commit on `main` and redeploy. Nothing in this branch writes data or changes schema, so a code revert is a complete rollback.
