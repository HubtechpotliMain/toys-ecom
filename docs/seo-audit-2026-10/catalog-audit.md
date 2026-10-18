# Catalog & Merchant Center readiness audit

Generated 2026-10-18T06:48:51.650Z by `apps/web/scripts/catalog-audit.mjs` against `https://api.khilonajunction.com/v1` and `https://www.khilonajunction.com`. GET requests only. All figures are observed counts.

- Products audited: **342** (list meta.total 342; detail fetch failures 0)
- In stock: 342 · bestSeller (detail): 0 · bestSeller (list endpoint): 59 · featured: 59
- Brand "Generic": **36** (10.5%)
- List vs detail disagreements: flags 59, price 0, stock 0; selling price above MRP: 0

## Field completeness

| Field | Products | % |
|---|---:|---:|
| has_description | 342 | 100% |
| description_ge_300_chars | 297 | 86.8% |
| has_short_description | 342 | 100% |
| has_meta_description | 340 | 99.4% |
| thumbnail_present | 342 | 100% |
| ge_3_images | 342 | 100% |
| all_images_have_alt | 1 | 0.3% |
| age_min_and_max | 211 | 61.7% |
| gtin_present | 0 | 0% |
| gtin_valid_checksum | 0 | 0% |
| mpn_present | 0 | 0% |
| weight_present | 0 | 0% |
| dimensions_present | 0 | 0% |
| specs_present | 341 | 99.7% |
| material_present | 142 | 41.5% |
| subcategory_present | 316 | 92.4% |
| return_policy_text | 339 | 99.1% |
| manufacturer_present | 16 | 4.7% |
| country_of_origin | 340 | 99.4% |

Images: 1412 total, 1408 without alt text. Title length: 58 over 70 chars, 0 over 150, 3 under 20.

Slug issues: {"over_80_chars":12,"trailing_digits":4}. Name issues (heuristic): {"keyword_stuffing":1}. trailing_digits is a heuristic; review the listed slugs in the CSV before acting.

Brands: Khilona Junction 299, Generic 36,  4, mamma mia 1, Aiko 1, Fibtech-tpmi 1.

Categories: Remote Control (RC) 58, Plush / Soft Toys 45, Outdoor & Sports 34, Diecast Toys 34, Role & Pretend Play 31, Educational & Learning 29, Musical Toys 26, Baby & Toddler 20, Puzzles & Games 16, Arts & Crafts 16, Building & Construction 11, Collectible Toys 9, STEM Toys 8, Barbie Dolls 5.

## Duplicate description clusters

0 clusters covering 0 products (exact normalised hash, or 5-word shingle Jaccard >= 0.8).


## Top 20 products to improve first

Importance = bestSeller 3 + featured 2 + trending 1 + in stock 3 + up to 2 for the category's share of in-stock products. Priority = importance x gap count (10 gaps: thin/missing description, duplicate description, <3 images, missing alt, no GTIN/MPN, no weight/dimensions, no material, no age range, name issue, Generic brand). No Search Console data was used.

| # | Slug | Category | Stock | BS/F | Gaps | Priority | Key gaps |
|---:|---|---|---|---|---:|---:|---|
| 1 | royal-park-slide-with-basketball-hoop-for-kids | Outdoor & Sports | in |  F | 6 | 37.03 | desc 268ch; 4 no-alt; no GTIN/MPN; no wt/dim; no material; no age |
| 2 | big-size-lamborghini-die-cast-124-metal-alloy-car-model-toy | Diecast Toys | in |  F | 6 | 37.03 | desc 280ch; 4 no-alt; no GTIN/MPN; no wt/dim; no material; no age |
| 3 | big-size-jesko-die-cast-124-metal-alloy-car-model-toy | Diecast Toys | in |  F | 6 | 37.03 | desc 259ch; 6 no-alt; no GTIN/MPN; no wt/dim; no material; no age |
| 4 | classic-scooter-die-cast-112-alloy-metal-model-toy | Diecast Toys | in |  F | 6 | 37.03 | desc 275ch; 4 no-alt; no GTIN/MPN; no wt/dim; no material; no age |
| 5 | big-size-g-wagon-class-amg-mercedes-die-cast-124-alloy-metal-car | Diecast Toys | in |  F | 6 | 37.03 | desc 293ch; 6 no-alt; no GTIN/MPN; no wt/dim; no material; no age |
| 6 | die-cast-alloy-metal-vezpa-scooter-model-toy | Diecast Toys | in |  F | 6 | 37.03 | desc 266ch; 4 no-alt; no GTIN/MPN; no wt/dim; no material; no age |
| 7 | dubai-police-metal-die-cast-car-model-toy | Diecast Toys | in |  F | 6 | 37.03 | desc 292ch; 5 no-alt; no GTIN/MPN; no wt/dim; no material; no age |
| 8 | 2-in-1-tesla-cyber-truck-die-cast-metal-alloy-car-with-metal-bike | Diecast Toys | in |  F | 6 | 37.03 | desc 276ch; 5 no-alt; no GTIN/MPN; no wt/dim; no material; no age |
| 9 | remote-control-sports-car | Remote Control (RC) | in |  F | 5 | 35 | desc 172ch; 5 no-alt; no GTIN/MPN; no wt/dim; no age |
| 10 | calling-smart-sunglasses-with-mic-and-touch-controls | Collectible Toys | in |  F | 6 | 31.86 | 4 no-alt; no GTIN/MPN; no wt/dim; no material; no age; Generic |
| 11 | smart-music-boxing-pad-with-gloves-wall-mounted-punching-target | Outdoor & Sports | in |  F | 5 | 30.86 | 4 no-alt; no GTIN/MPN; no wt/dim; no material; Generic |
| 12 | tusker-straight-slide-for-kids | Outdoor & Sports | in |  F | 5 | 30.86 | 4 no-alt; no GTIN/MPN; no wt/dim; no material; no age |
| 13 | octa-slide-combo-with-basketball-hoop-for-kids | Outdoor & Sports | in |  F | 5 | 30.86 | 4 no-alt; no GTIN/MPN; no wt/dim; no material; no age |
| 14 | octa-slide-for-kids-with-basketball-hoop-3-step-indoor-outdoor-play-set | Outdoor & Sports | in |  F | 5 | 30.86 | 4 no-alt; no GTIN/MPN; no wt/dim; no material; no age |
| 15 | 124-pioneer-jeep-die-cast-metal-alloy-car-model-toy | Diecast Toys | in |  F | 5 | 30.86 | 5 no-alt; no GTIN/MPN; no wt/dim; no material; no age |
| 16 | ronaldo-football-player-action-figure-with-ball | Role & Pretend Play | in |  F | 5 | 30.34 | 4 no-alt; no GTIN/MPN; no wt/dim; no material; Generic |
| 17 | spider-superhero-bobblehead-for-car-desk | Role & Pretend Play | in |  F | 5 | 30.34 | 4 no-alt; no GTIN/MPN; no wt/dim; no material; Generic |
| 18 | superhero-style-bobblehead-action-figure-car-dashboard-decoration-desk-decor | Role & Pretend Play | in |  F | 5 | 30.34 | 4 no-alt; no GTIN/MPN; no wt/dim; no material; Generic |
| 19 | kids-smart-walkie-talkie-with-camera-voice-call-and-screen | Role & Pretend Play | in |  F | 5 | 30.34 | 4 no-alt; no GTIN/MPN; no wt/dim; no material; Generic |
| 20 | fashion-dress-up-beauty-case-toy-for-girls-with-hair-dryer | Role & Pretend Play | in |  F | 5 | 30.34 | 4 no-alt; no GTIN/MPN; no wt/dim; no material; Generic |

## Merchant Center risks

- **Live feed**: `https://www.khilonajunction.com/feed/google-merchant.xml` returned HTTP 200 with **0 items** at 2026-10-18.
- Simulated buildItem() output from the list API: 342 items; 0 would be "out of stock".
- Identifiers: 0 items would carry g:gtin; 0 have a barcode the GTIN pattern rejects; 338 would be sent with identifier_exists=no (no GTIN, no MPN, brand present).
- Missing g:image_link: 0. Price mismatches vs PDP detail: 0. Availability mismatches vs PDP detail: 0.
- Variants: 141 products have >1 variant, 15 with differing variant prices; the feed emits one item per product at the product-level price with no item_group_id.
- Empty brand name (no g:brand and no identifier_exists): die-cast-classic-car-132-scale-detailed-engine-display, unicorn-plush-soft-toy, light-sound-space-toy-gun, water-magic-learning-book-set-of-6.
- Products with brand "Generic": 36. Merchant Center treats "Generic" as no brand; these need either a real brand or brand omitted plus identifier_exists=no.

| Policy page | HTTP | noindex |
|---|---:|---|
| /shipping-policy | 200 | no |
| /returns | 200 | no |
| /refund | 200 | no |
| /cancellation | 200 | no |
| /terms | 200 | no |
| /privacy | 200 | no |
| /contact | 200 | no |

## Live JSON-LD schema check (Googlebot UA)

| Slug | HTTP | Product blocks | Offer | LD price | API price | Price ok | Currency ok | Availability ok | Reviews (API) | Rating/review emitted | Missing recommended |
|---|---:|---:|---|---:|---:|---|---|---|---:|---|---|
| kids-learning-tablet-toy-alphabet-words-piano-songs-with-led-screen | 200 | 1 | Offer | 515.00 | 515 | yes | yes | yes | 0 | no | gtin, offers.shippingDetails |
| ronaldo-football-player-action-figure-with-ball | 200 | 1 | Offer | 475.00 | 475 | yes | yes | yes | 0 | no | gtin, offers.shippingDetails |
| lionel-messi-argentina-action-figure | 200 | 1 | Offer | 476.00 | 476 | yes | yes | yes | 0 | no | gtin, offers.shippingDetails |
| spider-superhero-bobblehead-for-car-desk | 200 | 1 | Offer | 390.00 | 390 | yes | yes | yes | 0 | no | gtin, offers.shippingDetails |
| superhero-style-bobblehead-action-figure-car-dashboard-decoration-desk-decor | 200 | 1 | Offer | 390.00 | 390 | yes | yes | yes | 0 | no | gtin, offers.shippingDetails |
## Analyst notes (observed 2026-10-18)

- **Merchant feed empty in prod at 2026-10-18.** The live feed returns HTTP 200 with 0 `<item>`s. Root cause, confirmed by the coordinator: `route.ts` requests `limit=200` and the API caps list requests at 100, so the first page fails and the `catch` serves an empty channel. A fix is in progress elsewhere. The feed-consistency figures above therefore come from simulating `buildItem()` against the list API, not from the live feed.
- **bestSeller flag is not usable from the list endpoint.** `/products` reports `bestSeller=true` on all 59 featured products. Product detail reports `bestSeller=false` on all 342. The cause is `apps/api/src/modules/catalog/catalog.repository.ts:886` (`bestSeller: p.isFeatured`). This audit uses the detail flags, so priority ranking rests only on featured (59), in-stock, and category share. No product carries the bestSeller flag in the PIM.
- **No product identifiers at all.** 0 of 342 have a barcode/GTIN or MPN, and 0 have weight or dimensions. 338 feed items would go out with `identifier_exists=no`. The other 4 have an empty brand name, so they get neither `g:brand` nor `identifier_exists`, which Merchant Center flags as missing brand/identifiers.
- **"Generic" brand is published in JSON-LD** (`"brand":{"@type":"Brand","name":"Generic"}`) and would also go into `g:brand` for 36 products. Google treats "Generic" as no brand.
- **Image alt text is nearly absent.** 1,408 of 1,412 gallery images have no `alt` in the PIM.
- **JSON-LD on all 5 samples:** price, `priceCurrency=INR` and availability match the API. No `aggregateRating` or `review` is emitted, which is correct because 0 products have reviews. `hasMerchantReturnPolicy` is present. `offers.shippingDetails` is missing on all 5, and `gtin` is absent because there is no source data. The 342 products sampled were all in stock, so the out-of-stock path was not exercised live.
- **The 4 slugs with trailing digits** (`...-132`, `...-1-20`, `...-set-of-3`, `...-set-of-6`) are scale or set-size suffixes, not duplicate markers. The 1 keyword-stuffing hit is a comma-list title: `duck-soft-toy-sitting-cartoon-plush-yellow-orange-big-ears-kids-gift`.
- **No duplicate descriptions** were found by either the exact or the near-duplicate (Jaccard >= 0.8) test. 45 descriptions are under 300 characters, and the shortest is 129.
- **Variants:** 141 products have more than one variant, and 15 of them have differing variant prices. The feed sends one item per product at the product-level price with no `item_group_id`.
