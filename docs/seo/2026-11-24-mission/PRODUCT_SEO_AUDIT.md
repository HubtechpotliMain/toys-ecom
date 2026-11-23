# Product SEO Audit

**Date:** 24 Nov 2026 · **Scope:** all 749 published products (list API + Merchant feed) and a 30-product detail sample (every 25th product).

The full inventory is in `data/product-inventory.csv`: one row per product with name length, brand, category, age range, price, MRP, description length and a `flags` column.

## 1. Whole catalogue (749 products, measured)

| Check | Count | Share | Note |
|---|---|---|---|
| In the sitemap and in the Merchant feed | 749 / 749 | 100% | Counts match the API total |
| In stock | 749 | 100% | |
| Has a primary image | 749 | 100% | All on `pub-…r2.dev` |
| Has an MRP above the selling price | 748 | 99.9% | 1 product has none |
| **No GTIN (barcode) and no MPN** | **749** | **100%** | Feed sends `identifier_exists = no` for every item |
| **Brand is "Generic" or missing** | **365** | **49%** | 363 "Generic", 2 none. No brand is sent to Google for these |
| **No age range** | **191** | **26%** | Missing from age pages; no audience in structured data |
| Has at least one review | 0 | 0% | No rating markup is emitted, correctly |
| Name longer than 70 characters | 116 | 15% | Truncated in search results; the stored meta title is used instead |
| Name shorter than 20 characters | 5 | 0.7% | |
| Description under 120 characters | 162 | 22% | Thin |
| Description under 300 characters | 221 | 30% | Includes the 162 above |
| Description 600 characters or more | 209 | 28% | |
| Exact duplicate descriptions | 0 | 0% | |
| Duplicate product names | 0 | 0% | |
| Primary image is a PNG | 38 | 5% | Larger files than WebP |
| Primary image filename is "Untitled…", a screenshot or similar | 17 | 2% | |

### Brand distribution

Generic 363 · Khilona Junction 294 · Ekta 27 · Manku 22 · TNS 9 · Alia 8 · Centy 8 · Dolly 4 · Annie 4 · ZD Toys 4 · none 2 · Shinsei, mamma mia, Aiko, Fibtech-tpmi 1 each.

### Category distribution

remote-control-rc 132 · action-figure 110 · musical-toy 74 · diecast 61 · outdoor-sports 60 · plush-soft-toys 48 · educational-learning 41 · collectibles 39 · toys-games 34 · arts-crafts 32 · fashion-dolls 31 · baby-toddler 30 · role-pretend-play 27 · building-construction 19 · stem-toys 11.

## 2. Detail sample (30 products)

| Check | Result |
|---|---|
| Meta title present | 30 / 30 |
| Meta title over 60 characters | 0 |
| Meta description present | 30 / 30 |
| Meta description under 120 characters | 4 |
| Meta description over 160 characters | 0 |
| Focus keyword set | 30 / 30 |
| SEO fields marked as AI-generated | 30 / 30 |
| **Gallery images with stored alt text** | **0 of 137** |
| Fewer than 4 images | 0 |
| Any image under 800 px wide | 0 |
| Has FAQ content | 30 / 30 |
| Has related products from the API | 30 / 30 (8 each) |
| 4 or fewer specifications | 21 / 30 |
| Weight on any variant | 0 / 30 |
| Manufacturer recorded | 1 / 30 |
| No subcategory | 7 / 30 |

## 3. Decision: what was and was not rewritten

**Not rewritten:** titles, meta descriptions, H1s and existing descriptions. The sample shows they are present, unique and in range. Rewriting good content risks losing what already works and was explicitly ruled out by the brief.

**Queued for the Claude content run** (drafts only, human approval):

1. The 162 products with a description under 120 characters.
2. The next 59 with a description under 300 characters.
3. Image alt text for all gallery images. This is a separate vision task on the Gemini/OpenAI chain and has no batch runner yet (IMAGE_SEO_AUDIT IMG-1).

The filter for 1 and 2 is `flags` contains `short_description` in the CSV.

**Cannot be generated, must be entered by staff** (the existing fact checker rejects any draft that invents them):

- GTIN and MPN: 749 products.
- Real brand: 365 products.
- Age range: 191 products.
- Weight, dimensions, material, manufacturer: almost all products.

These are the biggest remaining product-SEO gap and they are data entry, not copywriting. Missing identifiers and brands limit Google Shopping matching more than any description does.

## 4. Data errors spotted (approval queue, not changed)

- `train-domino-set-for-kids-automatic-domino-laying-toy` is in **Musical Toys**. It is a domino toy.
- `pokemon-trading-card-game-…` is branded **Khilona Junction**. Pokémon cards are not a house-brand product.
- 294 products carry the store's own name as the brand. Where the product is a third-party item this is inaccurate brand data in the feed and in structured data.

A wrong category or brand is a fact error that the page, the feed and the structured data all repeat. Review these before any content run so drafts are not written on top of wrong facts.

## 5. Changes made that affect every product page

See SEO_IMPLEMENTATION_REPORT.md: related links in the HTML, corrected Offer structured data, and storefront refresh on product edits.
