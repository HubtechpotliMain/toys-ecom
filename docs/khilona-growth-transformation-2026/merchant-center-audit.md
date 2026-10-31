# Merchant feed audit (`/feed/google-merchant.xml`, live 2026-10-30)

Merchant Center diagnostics were **not available**: no account access this session. Everything below comes from the live feed and the live product API.

## Coverage (483 items)

| Attribute | Items | Notes |
|---|---|---|
| `g:id` (product slug) | 483 | Same id GA4 and Meta events use (`lib/analytics/events.ts`), so item ids reconcile across Shopping, GA4 and Meta |
| `title`, `description`, `link`, `g:image_link` | 483 | Links match the sitemap 1:1. Descriptions are the product description, not keyword lists |
| `g:availability` | 483 | Product-level stock. Matches product pages (spot-checked: the 3 products whose default variant is a 0-stock placeholder still show "in stock" on page and in feed, because colour variants carry stock) |
| `g:price` | 483 | The selling price, which matches the PDP and JSON-LD (e.g. `780.00 INR` = page ₹780). No `g:sale_price`: MRP is not sent as a strikethrough. That is accurate, and it avoids a "fake reference price" risk |
| `g:condition` | 483 | `new` |
| `g:identifier_exists` | 483 | `no` on every item: there are 0 GTINs and 0 MPNs in the catalogue |
| `g:brand` | 295 | 292 = "Khilona Junction", plus 3 others. 184 "Generic" items correctly omit brand |
| `g:product_type` | 483 | category name |
| `g:google_product_category` | **47** | Only Collectible Toys (31) and Arts & Crafts (16) are mapped. 436 items rely on Google's own classification |
| `g:shipping` | 0 | Shipping must come from Merchant Center account settings. They must state ₹49 below ₹300 and free from ₹300 (unverified) |
| return policy | — | Must be configured in Merchant Center (unverified). The product JSON-LD declares 7 days, free return, by mail. That must match the live refund policy and the MC setting |
| `g:custom_label_0` | present | age band, e.g. `age 36-60 months` |
| variants / `item_group_id` | not used | one item per product; colour/size variants are not exported |

## Findings

1. **Brand = store name on 292 items (P1, owner decision).** Google expects the manufacturer's brand. A store name is acceptable only for products you make or private-label. Many of these items carry third-party marques in their titles (Lamborghini, BMW, Mercedes, Range Rover, Tesla, Bugatti, JCB, Shinchan, Avengers, Ronaldo). If they are not your private label, the brand field is inaccurate. Where licensing cannot be shown, character and marque names in titles risk disapproval under the counterfeit and trademark policies. **Action:** confirm with suppliers which items are private-label and which are licensed. Set brand to the true manufacturer where known, and otherwise omit it (as "Generic" items already do).
2. **No product identifiers (P2).** Correctly declared `identifier_exists=no`. Add real GTINs (EAN-13 from packaging) where the supplier provides them. Never invent them.
3. **`google_product_category` on 47/483 (P2).** Map the 15 storefront categories to Google taxonomy (e.g. Toys & Games > Toys > Remote Control Toys; Dolls, Playsets & Toy Figures; Musical Toys; Stuffed Animals; Educational Toys). This is a code change in the feed route's category map. Not done this session; needs the owner to confirm the mapping.
4. **Shipping and returns live outside the feed (P1, verify).** Add `g:shipping` per item, or confirm the MC account rules equal the backend policy: ₹49 below ₹300 merchandise subtotal, free from ₹300, plus ₹10 COD handling for COD orders. Google cannot model the COD fee, so the price shown in Shopping must never exceed the prepaid checkout total.
5. **Image host is `pub-…r2.dev` (P2).** Cloudflare's `r2.dev` public URLs are rate-limited and documented as not for production. Merchant Center image crawls and Google Images would be steadier on a custom domain (e.g. `media.khilonajunction.com`), plus a redirect plan for existing URLs.
6. **Freshness.** The feed is ISR. A price or stock change can take about 1–2 h to appear (Next data cache). Acceptable for Merchant Center's daily fetch. For flash stock-outs, trigger `/api/revalidate` from the PIM write path (already used for product pages).
7. **Count reconciliation:** feed 483 = sitemap 483 = API total 483, with 0 duplicate ids.

## Update, 31 Oct

Finding 3 is fixed and live. All 15 live categories now map to a Google product category, and every value is copied verbatim from Google's `taxonomy-with-ids.en-US.txt` (2021-09-21). The two previously mapped values did not exist in the taxonomy ("Toys > Collectible Toys", "Arts & Crafts Supplies"), so even those 47 items carried an invalid category. Mixed categories (Collectible Toys, Toys & Games) map to the nearest correct parent. `apps/api/test/google-product-taxonomy.spec.ts` rejects any path outside the verified list. Barbie Dolls is now Fashion Dolls (→ Dolls). Findings 1, 2, 4 and 5 are unchanged and still need owner data or Merchant Center access.

## Not verifiable here

Merchant Center item disapprovals, policy warnings, account-level shipping and returns, and whether free listings are enabled. These need MC access.
