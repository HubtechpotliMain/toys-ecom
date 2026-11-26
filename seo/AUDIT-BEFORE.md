# Audit before (live site, 26 Nov 2026)

Measured on `https://www.khilonajunction.com` (deployed `3c2f3628`) before any change on this branch.

## How it was measured

The claude-seo plugin (`/seo audit`, `/seo technical`…) needs Python 3.10+, which is not installed on this PC (`/seo doctor`). Python was not installed for you (it is a system install; see DECISIONS.md D-1). Instead:

- Repo validator on 21 URLs: `node apps/web/scripts/seo-validate.mjs --base https://www.khilonajunction.com --urls …` (home, 3 categories, page 2, a sort URL, a brand filter URL, 2 products, 4 explore pages, search, an unknown product, blog, about, contact, refund policy, a CMS page, a brand page).
- `curl` with a Googlebot user agent for raw HTML, robots meta, canonical and `<html lang>`.
- Link checks on navigation targets; read-only reads of the public API.
- Competitors: the structural sample taken the same morning (`docs/seo/COMPETITOR-SAMPLE-2026-11-26.md` on branch `claude/seo-nov26`: FirstCry, Amazon.in, Flipkart, Hamleys, Myntra). Not fetched again.
- Not done: Lighthouse/field CWV (no CrUX/Search Console access; local Lighthouse not run in this round), `/seo drift baseline` (plugin unavailable).

## Health score

**72 / 100** (judgement score with the plugin's weights, same method as the 26 Nov report; no Search Console or field data).
Validator: 24 pages audited, **5 errors, 14 warnings, 5 info**.

## Issues, ranked

| # | Severity | Issue | Evidence | Fix lives in | Status |
|---|---|---|---|---|---|
| 1 | Critical | Filter and sort views are indexable: `?sort=price_asc` and `?brand=generic` on `/categories/remote-control-rc` return `index, follow` (canonical to the clean URL, but indexable), so each category has unlimited indexable duplicates. Validator: 5 duplicate-title errors | curl | `lib/seo-engine.ts` (`facetView`), `(listing)/products/page.tsx` | Fixed |
| 2 | High | Two sitewide nav links answer 404: `/explore/budget/1000-1999`, `/explore/budget/2000-above` (mega-menu, price dropdown, mobile grid, on every page) | curl | `lib/navigation.ts` | Fixed (links removed; dimensions need creating in admin) |
| 3 | High | No buying guide or FAQs on any category page; competitors (FirstCry, Flipkart) put both below the grid | live HTML | `lib/seo/category-content.ts`, `CategorySeoFooter.tsx` | Fixed for the 8 largest categories |
| 4 | High | Site names brands it does not sell: footer pills (LEGO, Hot Wheels, Funskool, Mattel, Hasbro, Barbie, Fisher-Price, Skillmatics → `/brands`), search placeholder "Search toys, LEGO, Hot Wheels, Funko…", mega-menu "LEGO, Hot Wheels, Hasbro" | live HTML, CMS `site-chrome` | `lib/search/search-constants.ts`, `lib/mega-menu-stations.ts`, `packages/types/src/site-chrome.ts` (default); **live pills are a saved admin value** | Code fixed; admin edit needed |
| 5 | High | Content depth: 221 product descriptions under 300 characters (24 Nov), 0 reviews, 382 "Generic" brand, 0 GTIN/MPN, 191 without age, at least 7 wrong ages | API, admin | data entry; `scripts/seo/draft-product-descriptions.mjs` | Script + 20 samples; data is owner work |
| 6 | Medium | Titles over 60 characters: page 2 of categories (68: "– Page 2" appended after the brand), explore pages (69), CMS page (69) | validator | `lib/seo-engine.ts` (`normalizeSiteTitle`, `withPageSuffix`, `exploreTitle`) | Fixed |
| 7 | Medium | `<html lang="en">` instead of `en-IN` | curl | `app/layout.tsx`, `app/global-error.tsx` | Fixed |
| 8 | Medium | 404 page: two robots metas (`noindex` and `noindex, nofollow`), no search box, no category links | curl | `app/not-found.tsx` | Fixed |
| 9 | Medium | `Organization.sameAs` empty although five social profiles are saved in admin | JSON-LD, CMS | `lib/json-ld.ts` | Fixed |
| 10 | Medium | No organisation-level return policy in markup | JSON-LD | `lib/json-ld.ts` | Fixed (7 days, no fee claim) |
| 11 | Medium | Stale seasonal page in the sitemap: `/pages/rakhi-sale-premium-toys`, title "Rakhi Toy Sale 2024" | sitemap | CMS | Owner decision (QUESTIONS.md) |
| 12 | Medium | The unknown-product 404 is served as Next's bare error shell (no H1 in HTML); the status is a correct 404 | curl | Next `htmlLimitedBots` behaviour | Open, low impact |
| 13 | Low | robots.txt does not name the AI crawlers | robots.txt | `app/robots.ts` | Fixed (all allowed) |
| 14 | Low | No `/llms.txt` | — | `app/llms.txt` | Added |
| 15 | Low | Homepage title "Khilona Junction \| Premium Toys for Every Age" has no head term | curl | `app/(shop)/page.tsx` | Waiting for your approval since 24 Nov (HOMEPAGE_SEO_AUDIT.md H-2) |
| 16 | Low | Validator flags ProductGroup pages as "Product missing" | validator | `scripts/seo-validate.mjs` | Validator limitation, not a site bug |
| 17 | Info | Thumbnails `alt=""` inside labelled buttons | validator | — | Correct as is |

## Already in good shape (no change needed)

Unknown slugs return a real 404; `?page=N` is self-canonical; search is `noindex, follow`; sitemap index with 7 children and real `lastmod`; one image per product in the product sitemap (all gallery images: not yet, needs an API endpoint); Merchant feed live (768 items) at `/feed/google-merchant.xml`; Product/ProductGroup + Offer (INR, live availability, MRP strikethrough, shipping details, return policy), BreadcrumbList, CollectionPage, BlogPosting; no rating markup (correct, 0 reviews); breadcrumbs visible; apex → www 308; static assets cached for a year; JSON-LD escapes `<`.

## Competitor patterns we still lack

| Pattern | Who | Where it stands |
|---|---|---|
| Buying guide + FAQs below the category grid | FirstCry, Flipkart, Myntra | Added for 8 categories; the other 7 are in the roadmap |
| Live facts in category intro ("N toys from ₹X") | FirstCry | Not done: needs a code change that reads the count at render |
| Ratings and reviews | all | Review requests built on `claude/seo-nov26` (not deployed) |
| Brand-led pages (LEGO, Hot Wheels) | all | Deliberately not adopted: not stocked |
