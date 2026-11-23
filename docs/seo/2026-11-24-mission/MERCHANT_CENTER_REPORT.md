# Google Merchant Center Report

**Date:** 24 Nov 2026 · **Source:** the public feed at `https://www.khilonajunction.com/feed/google-merchant.xml` (fetched once, 749 items, 992 KB) and its code (`apps/web/app/feed/google-merchant.xml/route.ts`).

**Not accessed:** the Merchant Center account. Disapprovals, feed-processing errors, free-listing status and account-level shipping and return settings are visible only there and are not reported here.

## 1. Feed health (measured)

| Check | Result |
|---|---|
| HTTP status | 200 |
| Items in feed | 749 |
| Products in catalogue / in sitemap | 749 / 749. **In sync** (on 22 Nov the feed had 506; that defect is gone) |
| Served from cache | Yes (`x-nextjs-cache: STALE`, regenerated in the background) |
| `g:id` | Product slug. Stable unless a slug is renamed |
| `title` | Product name, 749 / 749 |
| `description` | Real product description, 749 / 749. 162 are under 120 characters |
| `link` | Canonical product URL |
| `g:image_link` | 749 / 749 |
| `g:availability` | `in stock` for all 749, matching the catalogue |
| `g:price` | Selling price in INR |
| `g:condition` | `new` |
| `g:google_product_category` | Present on all 749. 39 map only to "Toys & Games > Toys" and 34 only to "Toys & Games" (the collectibles and toys-games categories) |
| `g:product_type` | Category name |
| `g:brand` | **384 of 749.** Absent where the brand is "Generic" or missing |
| `g:gtin` / `g:mpn` | **0 of 749** |
| `g:identifier_exists` | `no` on all 749 |
| `g:custom_label_0` | Age band in months, where an age exists |

## 2. Attributes that were missing

| Attribute | Before | After tonight (on branch) |
|---|---|---|
| `g:sale_price` | Absent. The feed sent only the selling price, so Google could not show the MRP struck through | **Added.** When the catalogue MRP is above the selling price: `g:price` = MRP, `g:sale_price` = selling price. 748 products qualify |
| `g:additional_image_link` | Absent: one image per product | **Added.** Up to 10 more images per product from the real gallery |
| `g:shipping` | Absent | **Not added in the feed.** Set shipping once at account level in Merchant Center (₹0 from ₹300 order value, otherwise your flat fee). An account-level rule cannot go stale the way a hard-coded feed value can |
| `g:item_group_id` | Absent | Not added. The feed has one item per product, not per variant. Needed only if variants are listed separately |
| `g:age_group`, `g:gender` | Absent | Not added. Required for apparel, optional for toys |

## 3. Things to know about `sale_price`

- Google shows a strikethrough only if it has seen the higher `price` charged for a period before the sale (its sale-price policy). Where it has not, the item is still approved; it is just shown without the strikethrough.
- The effective price Google compares with the landing page is `sale_price`, which equals the page's selling price. The page's structured data now also states the MRP as a struck-through price, so feed, page and markup agree.
- If an MRP in the catalogue is not a price the product is genuinely sold at elsewhere, do not rely on it. One product has no MRP.

## 4. Data gaps that limit Shopping performance (cannot be generated)

| Gap | Count | Effect | Fix |
|---|---|---|---|
| No GTIN | 749 | Google cannot match the item to its product catalogue. For branded products with a barcode this reduces visibility | Scan the barcode on the box into the variant's barcode field. **Never invent one** |
| No brand | 365 | `brand` is required for most branded products. "Generic" is correctly not sent | Enter the manufacturer brand where the box shows one |
| `identifier_exists = no` everywhere | 749 | Correct only for products that truly have no GTIN, MPN or brand (unbranded, handmade). For a product that has a barcode, declaring `no` is a policy mismatch | Resolves itself as GTINs and brands are entered: the code sends `no` only when both are missing |
| Broad Google category | 73 | Weaker matching for collectibles and "Toys & Games" | Map `collectibles` and `toys-games` to more specific taxonomy entries where the products allow |
| Short descriptions | 162 | Less text for query matching | Claude content run, as drafts |

## 5. A side effect worth knowing

Each time the feed is regenerated it reads all 749 product detail records. That same API endpoint records a product view. So every feed refresh adds one "view" to every product, as does every storefront page regeneration. Product view counts and anything derived from them (trending, most viewed) are therefore inflated by server traffic, not shoppers. It does not affect the feed. See REMAINING_TASKS.md (R-9).

## 6. Owner checklist in Merchant Center

1. Products → Feeds: confirm the scheduled fetch URL is the one above and note the last fetch time and item count (expect 749).
2. Products → Needs attention: export the list of disapproved and limited items with reasons.
3. Shipping and returns: confirm an account-level shipping service for India and a 7-day return policy that matches the site's policy page.
4. Growth → Manage programs: confirm **Free listings** is enabled.
5. After this branch is deployed: check that items show a sale price and more than one image, and that no "price mismatch" appears.
6. Send me the exports from steps 2 and 5 and I will work through them.
