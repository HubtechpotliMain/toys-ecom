# Competitor Analysis

**Date:** 24 Nov 2026

## Evidence status

- **No new competitor crawl or SERP sampling was run tonight.** The observations below are carried forward from `docs/seo-audit-2026-10/competitor-research.md` (collected 18 Oct 2026, sources and URLs listed there). Treat them as five weeks old.
- No traffic, ranking, authority or backlink figure for any competitor exists in this project, and none is stated here.
- Nothing was copied from any competitor. Only publicly visible page structure was noted.
- The Khilona Junction column is measured today.

## 1. How the large players structure discovery (observed, Oct 2026)

| Pattern | Who | What it does | Khilona Junction today |
|---|---|---|---|
| Category pages rank for head terms | Flipkart, FirstCry, Amazon.in, Hamleys | One strong listing per product type | 15 categories, 57 subcategories, all with unique titles |
| Modifier landing pages | FirstCry (`/mlpage/…`: rechargeable RC car, big RC cars, return gifts) | A page per common modifier with price and age filters | Subcategories and 19 explore pages cover some. No programmatic modifier pages, and none should be mass-generated without products behind them |
| Keyword search pages indexed | Amazon.in (`/s?k=…`) | Captures long-tail queries | `/search` is deliberately blocked. Correct for a 749-product store: indexed search pages would be thin duplicates |
| Shop-by-age taxonomy | Hamleys (0–18 months up to 12+), FirstCry | Age as a first-class navigation axis | 7 age pages exist. **191 products have no age**, so the pages under-represent the catalogue |
| Parenting and gift content hub | FirstCry Parenting; Chanak, Blix, Lattooland guides | Dated, specific guides that link to products with prices | 21 blog posts exist. Not linked from category or product pages |
| Trust statements | Chanak ("BIS Approved"), Nesta (ASTM + BIS, awards) | Safety and certification stated repeatedly | No certification is recorded per product, so none can be stated. Trust bar covers shipping, COD, returns |
| Local presence | Hamleys store pages | Store locator pages | Online only. No physical store should be implied |
| Reviews on product pages | All large players | Star ratings in results and on page | **0 reviews across 749 products** |

## 2. Gap table: where Khilona Junction can be better and more useful

| Gap | Why it matters | What "better" looks like here | Blocked by |
|---|---|---|---|
| Product facts | Marketplaces show brand, age, dimensions, material, what is in the box | Complete, checked facts on every product: age from the box, real brand, GTIN, size in cm, batteries needed | Staff data entry. 749 without GTIN, 365 without brand, 191 without age |
| Reviews | Ratings drive click-through and conversion | A post-delivery review request email; show real reviews only | No review-collection flow has produced a review yet |
| Guides tied to stock | Small stores rank with dated, specific gift guides | Each guide names 5 to 8 products that are in stock, with price, and is re-dated when refreshed | Editorial time. Drafting can use the Claude pipeline once enabled |
| Scale and collector information | Diecast collector queries return forums, not shops | A plain guide to 1:24 / 1:32 / 1:64: size in cm, what opens, display vs play | Needs real measurements |
| Honest sourcing detail | "Imported", "made in India", manufacturer | State country of origin and manufacturer per product | Manufacturer is recorded on 1 of 30 sampled products |
| Speed on listings | Marketplaces serve cached listings | Cached category pages | Fix written; see TECHNICAL_SEO_AUDIT §4 |

## 3. What not to imitate

- **Indexed search-result pages.** With 749 products they would be near-duplicates.
- **Brand pages for brands not stocked** (LEGO, Hot Wheels). The brand table already contains some; see CATEGORY_SEO_AUDIT §2.
- **Certification wording without certificates.**
- **Dozens of near-identical modifier pages** (one small site was seen ranking four near-duplicate "doctor set" pages). This is the spam pattern the brief rules out.

## 4. To finish this analysis properly

1. Authorise a keyword and SERP tool for India (Ahrefs or Similarweb via `/mcp`, or Google Keyword Planner exports).
2. Re-sample 10 queries per cluster on google.co.in with a dated log.
3. For each of Amazon.in, Flipkart, FirstCry and Hamleys, record on one matching product page: title pattern, structured data types, number of images, facts shown, review count. Compare against the same product type here.
