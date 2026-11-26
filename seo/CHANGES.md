# Changes on `seo/full-overhaul`

Storefront code and docs only. No API, database, checkout, cart, payment, auth, order or admin code was touched. No migration. Nothing is pushed or deployed.

## Technical SEO

| What | Files | Why |
|---|---|---|
| Sort/filter/price views of category, subcategory and `/products` pages are served `noindex, follow`, canonical to the clean listing. Clean listings and `?page=N` stay indexable | `apps/web/lib/seo-engine.ts` (`facetView` on `SeoContext`, used by `categoryMeta`), `apps/web/app/(shop)/(listing)/products/page.tsx` (also treats `sort` as a facet) | Live, `?sort=` and `?brand=` were `index, follow`: unlimited indexable duplicates per category |
| Title rule: ≤ 60 characters; brand suffix only if it fits; drop the suffix before shortening; shorten at a word boundary, never ending on a connector. "– Page N" goes before the brand. Budget and occasion templates reworded to fit with the brand | `lib/seo-engine.ts` (`normalizeSiteTitle`, `truncateAtWord`, `withPageSuffix`, `exploreTitle`) | Live page 2 was 68 characters, explore pages 69 |
| `<html lang="en-IN">` | `app/layout.tsx`, `app/global-error.tsx` | Market is India |
| 404 page: a single robots meta, an H1, a GET search form, 8 top categories, 5 age links | `app/not-found.tsx` | It had two conflicting robots metas and only a "Go home" button |
| robots.txt names Googlebot, Bingbot and the AI search/answer crawlers, all allowed, with the same disallow list as `*` | `app/robots.ts` | Brief; see DECISIONS.md D-4, D-5 |
| Removed two nav links that answer 404 (`/explore/budget/1000-1999`, `/2000-above`) | `lib/navigation.ts` | They were on every page (mega-menu, price dropdown, mobile grid) |
| `/llms.txt` | `app/llms.txt/route.ts`, `lib/seo/llms-txt.ts` | AI-readiness, cheap |

## Structured data

| What | Files |
|---|---|
| `Organization.sameAs` = the 5 profiles saved in admin site chrome (env override kept) | `lib/json-ld.ts` |
| Organisation-level `MerchantReturnPolicy` (India, 7 days, link to /returns, no fee claim) | `lib/json-ld.ts` |
| `WebSite.alternateName` | `lib/json-ld.ts` |

Already correct and unchanged: Product/ProductGroup + Offer, BreadcrumbList, CollectionPage, BlogPosting, FAQPage, `<` escaping.

## On-page and content

| What | Files | Why |
|---|---|---|
| Buying guide (150–300 words, 4 sections) and 5 FAQs for the 8 largest categories, on page 1 of the clean category URL only. Admin FAQs still win | `lib/seo/category-content.ts`, `components/category/CategorySeoFooter.tsx`, `components/category/CategoryPageView.tsx` | The gap the competitor sample found. Every store fact is from `shipping-rule.ts` and the policy pages (DECISIONS.md D-9) |
| Stop naming unstocked brands: search placeholder, mega-menu brand card, default footer brand pills | `lib/search/search-constants.ts`, `lib/mega-menu-stations.ts`, `packages/types/src/site-chrome.ts` | LEGO, Hot Wheels etc. are not sold. The live pills need an admin edit (MANUAL-TODO.md) |
| Product description draft script + 20 samples | `scripts/seo/draft-product-descriptions.mjs`, `seo/samples/product-description-drafts.csv` | Drafts from stored attributes only; flags missing facts and wrong ages. Writes nothing to the database |

## Google Shopping feed

| What | Files |
|---|---|
| `g:age_group` from the stored minimum age, left out when the product name contradicts it | `lib/seo/merchant-feed.ts`, `app/feed/google-merchant.xml/route.ts` |
| `g:shipping` per item: ₹49 under ₹300, free from ₹300 (matches `shipping-rule.ts`) | same |

## Tests added

`apps/web/lib/__tests__/seo-titles-facets.test.ts` (titles, pagination, facet noindex, llms.txt), `category-content.test.ts` (word counts, FAQ counts, uniqueness, no BIS/unstocked-brand/delivery-time claims, store facts), `merchant-feed-fields.test.ts` (age group, shipping). One existing test updated for the new budget title.

## How to verify after deploy

```powershell
curl.exe -s -A Googlebot "https://www.khilonajunction.com/categories/remote-control-rc?sort=price_asc" | Select-String -Pattern 'name="robots"|rel="canonical"'
```
Expect `noindex, follow` and the canonical `/categories/remote-control-rc`.

```powershell
curl.exe -s -A Googlebot "https://www.khilonajunction.com/categories/remote-control-rc?page=2" | Select-String -Pattern '<title>'
```
Expect `Remote Control (RC) Toys Online in India – Page 2` (≤ 60).

```powershell
curl.exe -s https://www.khilonajunction.com/robots.txt
```
```powershell
curl.exe -s https://www.khilonajunction.com/llms.txt
```
```powershell
curl.exe -s -o NUL -w "%{http_code}" https://www.khilonajunction.com/zzz-not-a-page
```
Expect 404, and in the HTML one `name="robots"`, an H1 "Page not found" and a search form.

Also check on the live site: `/categories/remote-control-rc` shows "How to choose a remote control toy" and 5 FAQs below the grid; `<html lang="en-IN">`; the feed has `<g:age_group>` and `<g:shipping>`; the full validator run:

```powershell
node apps/web/scripts/seo-validate.mjs --base https://www.khilonajunction.com --max 150
```

Then Google's Rich Results Test on one product, one category and the homepage (Organization with `sameAs` and return policy).
