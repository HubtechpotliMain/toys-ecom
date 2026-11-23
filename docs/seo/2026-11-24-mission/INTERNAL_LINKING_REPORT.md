# Internal Linking Report

**Date:** 24 Nov 2026 · **Source:** links counted in the server HTML of 13 live pages (what a crawler sees before any JavaScript runs), the sitemaps, and the storefront code.

## 1. Links in server HTML, per template (live, before tonight's changes)

| Template | Links to products | Links to categories | Assessment |
|---|---|---|---|
| Homepage | 36 | 15 | Good |
| Category (`/categories/remote-control-rc`) | 40 | 21 | Good. "Load more" is a real `?page=2` link |
| Subcategory | 40 | 17 | Good |
| Brand | 20 | 10 | Good |
| All products (`/products`) | 24 | 6 | Fine |
| **Product page** | **0** | 7 or 8 | **Problem** |
| Blog index | 0 | 6 | Expected for an index |
| Explore hub | 0 | 6 | Links to explore landings instead |

## 2. The main defect: product pages were dead ends

Each product page links up to its category (breadcrumb, header menu) but its HTML linked to **no other product**. "You may also like", "Customers also bought" and "Recently viewed" are carousels that load in the browser only after the shopper scrolls to them, so a crawler never sees them.

Effects:

- 749 product pages passed no link value sideways to related products.
- A product's only inbound links were listing pages. Listings show 40 per page, so a product deep in a 132-product category is reachable only through `?page=4`.

### Fix (on branch)

`ProductRelatedLinks` renders in the server HTML of every product page:

- up to 3 listing links: subcategory, category, and brand (only a real brand, never "Generic");
- up to 8 product links, taken from the related products the API already returns with the page (related → frequently bought together → same brand → next age band), de-duplicated and never the product itself.

Anchor text is the real product, category or brand name. No generated copy. No extra API call. No client JavaScript.

The 30-product sample shows the API returned 8 related products for all 30, so every product page gains about 8 product links and 2 or 3 listing links.

## 3. Other findings

| ID | Priority | Finding | Evidence | Action |
|---|---|---|---|---|
| L-1 | P1 | Product pages had no product-to-product links | §2 | **Fixed on branch** |
| L-2 | P2 | Blog posts are not linked from product or category pages | Category and product HTML contain no `/blog/` links | Add "Buying guides" links on the matching category page. 21 posts exist; the mapping is in CONTENT_STRATEGY.md §5. Needs a small CMS or code change: **not done** |
| L-3 | P2 | It is not known whether blog posts link to products and categories | Post bodies were not crawled tonight | Check the 21 posts; each should link to its category and 3 to 5 named products |
| L-4 | P2 | Explore age and interest pages and categories target overlapping queries with no cross-link policy | `/explore/interest/stem` vs `/categories/stem-toys`; `/explore/interest/building-blocks` vs `/categories/building-construction` | Pick one canonical target per query once Search Console data is available, then link the other to it |
| L-5 | P3 | Subcategories with fewer than 3 products are `noindex` but still linked from their parent | By design | Fine. They become indexable when products are added |
| L-6 | P3 | Page 1 of a listing renders a link with `href="?"` | Noted in the 22 Nov audit | Cosmetic: resolves to the same URL |
| L-7 | P3 | Seven sampled products have no subcategory | 7 of 30 | They are reachable only from the parent category. Assign subcategories where one fits |

## 4. Orphan check

A page is an orphan if no internal link reaches it.

- **Products:** every product is in the sitemap and in its category listing. With `?page=N` crawlable, none is a true orphan. After the fix each also receives links from related products.
- **Categories and subcategories:** all 15 categories are linked from the homepage and the menu; subcategories from their parent.
- **Brands:** linked from `/brands`.
- **Blog posts:** linked from `/blog`.
- **Not verified:** a full link graph. That needs a complete crawl, which was not run (it has previously triggered cached "not found" pages). The daily monitor in SEO_AUTOMATION_ARCHITECTURE.md §3 would compute it safely at low concurrency.

## 5. Anchor text rules used

1. The link text is the name of the thing linked to.
2. No "click here", no keyword variants pointing at the same URL.
3. One link per target per block.
4. No more than about 11 added links per product page.
