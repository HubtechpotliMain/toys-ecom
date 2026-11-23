# Structured Data Report

**Date:** 24 Nov 2026 · **Source:** JSON-LD parsed from 13 live pages, the builders in `apps/web/lib/json-ld.ts`, and unit tests added tonight.

**Validation method:** every `application/ld+json` block on the sampled pages was parsed as JSON (all valid) and its fields read. Google's Rich Results Test was **not** run: it needs an interactive browser session against a deployed URL, and the changes here are not deployed. Run it on two product URLs after deploy (REMAINING_TASKS.md).

Eligibility for a rich result never guarantees Google will show one.

## 1. What each template emits (live)

| Template | Types | Valid JSON |
|---|---|---|
| Every page | OnlineStore + WebSite (one `@graph`) | yes |
| Product | Product (with Offer), FAQPage, BreadcrumbList | yes |
| Category, subcategory, brand | CollectionPage (with ItemList), BreadcrumbList | yes |
| Blog index, `/products`, `/explore`, homepage | OnlineStore + WebSite only | yes |
| 404 | Unknown path: OnlineStore + WebSite. Unknown product: none | yes |

## 2. Product markup, field by field (live sample)

| Field | Live value | Accurate? |
|---|---|---|
| `name`, `description`, `url`, `image` (4) | From the catalogue | Yes |
| `sku` | `racing-gear-car-toy-for-kids-light-and-music-DEFAULT` | Yes: the real stored SKU (auto-generated from the slug) |
| `gtin`, `mpn` | Absent | Correct: the catalogue has none. Never invented |
| `brand` | Absent on this product (brand is "Generic") | Correct: placeholder brands are suppressed |
| `category` | Musical Toys | Matches the catalogue |
| `audience` | 3 to 5 years | Matches `age_min` 36, `age_max` 60 months |
| `offers.price` | 493.00 INR | Matches the page |
| `offers.availability` | InStock | Matches inventory |
| `offers.hasMerchantReturnPolicy` | 7 days, by mail, **FreeReturn** | **Days are right. "FreeReturn" was not supported**: the policy text never says who pays return shipping |
| `aggregateRating`, `review` | Absent | Correct: 0 reviews exist |
| Struck-through MRP (₹549) | Absent | Gap: the page shows it, the markup did not |
| `shippingDetails` | Absent | Gap |

## 3. Changes made tonight (`apps/web/lib/json-ld.ts`)

| Change | Rule applied | Test |
|---|---|---|
| Added `priceSpecification` with `StrikethroughPrice` | Only when the MRP is higher than the selling price | `states the struck-through MRP only when it is higher than the price` |
| Added `shippingDetails` with a ₹0 rate, destination India | Only when the product alone reaches the free-shipping order value the API returns (₹300 today). Below that the fee depends on the whole cart, so nothing is stated. No delivery time is given because none is promised on the page | `states free delivery only when the product alone reaches the threshold` |
| Removed `returnFees: FreeReturn` | Unsupported claim | `does not claim free returns` |
| Removed the WebSite `SearchAction` | Its target, `/search`, is blocked in robots.txt and noindexed; Google has also retired the sitelinks search box | `does not point crawlers at the blocked /search route` |
| Guard test | Ratings, identifiers and a placeholder brand are never emitted | `never invents ratings, identifiers or a brand` |

**Decision for you:** if returns really are free, say so in the return policy text and the markup can state it again. If the customer pays, the markup should carry `returnFees: ReturnShippingFees` with the amount. Either is a one-line change once the policy says which.

## 4. Open items

| ID | Priority | Item | Why not done |
|---|---|---|---|
| SD-1 | P2 | Multi-variant products emit one Offer for the default variant. Google's variant model is `ProductGroup` with `hasVariant`. | Needs each variant's own URL or a `?variant=` convention and per-variant images. A design decision, not a quick fix. |
| SD-2 | P2 | `Organization.sameAs` is empty. | Needs the build variable `NEXT_PUBLIC_SOCIAL_PROFILES`. |
| SD-3 | P3 | Blog index and `/products` have no page-level type. | Low value. `ItemList` on `/products` could be added with the listing work. |
| SD-4 | P3 | FAQPage markup is present on every product. | Google shows FAQ rich results only for a small set of authoritative sites, so expect no visible result. The markup is harmless and the visible FAQ is useful. |
| SD-5 | P3 | The unknown-product 404 has no H1 and no JSON-LD while the generic 404 has both. | Cosmetic. |
| SD-6 | P1 (data) | `brand` is missing on 365 products and `gtin`/`mpn` on all 749. | Data entry. Cannot be generated. |

## 5. Rules these builders follow

1. A field is emitted only when the catalogue holds a value for it.
2. Price, currency and availability come from the same payload that renders the page.
3. No rating or review markup without real reviews.
4. No identifier is derived or guessed.
5. Policy claims (returns, shipping) must be readable on the page.
