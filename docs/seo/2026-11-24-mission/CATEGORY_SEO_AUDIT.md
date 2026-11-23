# Category, Subcategory and Brand SEO Audit

**Date:** 24 Nov 2026 · **Source:** live category tree and brand list from the public API, 4 live listing pages, product counts from the 749-product inventory. Data: `data/category-inventory.csv`.

## 1. Categories (15 active)

| Category | Products | Subcategories | Description (chars) | Meta title | Meta description | Image |
|---|---|---|---|---|---|---|
| Remote Control (RC) | 132 | 8 | 395 | yes | yes | yes |
| Action Figures | 110 | **0** | **143** | yes | yes | yes |
| Musical Toys | 74 | 4 | 327 | yes | yes | yes |
| Diecast Toys | 61 | 6 | 309 | yes | yes | yes |
| Outdoor & Sports | 60 | 6 | 367 | yes | yes | yes |
| Plush / Soft Toys | 48 | 4 | 362 | yes | yes | yes |
| Educational & Learning | 41 | 3 | 355 | yes | yes | yes |
| Collectible Toys | 39 | 3 | 457 | yes | yes | yes |
| Toys & Games | 34 | 5 | **28** | yes | yes | yes |
| Arts & Crafts | 32 | 3 | 403 | yes | yes | yes |
| Fashion Dolls | 31 | 2 | 179 | yes | yes | yes |
| Baby & Toddler | 30 | 4 | 397 | yes | yes | yes |
| Role & Pretend Play | 27 | 5 | 400 | yes | yes | yes |
| Building & Construction | 19 | 3 | 469 | yes | yes | yes |
| STEM Toys | 11 | 1 | 248 | yes | yes | yes |

All 15 have a meta title, meta description and image. 57 subcategories exist; 51 are in the sitemap (the rest hold fewer than 3 products and are correctly `noindex`).

### Findings

| ID | Finding | Evidence | Action |
|---|---|---|---|
| C-1 | **Toys & Games** has a 28-character description | Inventory | Write a real introduction, or merge the category. "Toys & Games" overlaps every other category and has no distinct search intent. **Approval queue.** |
| C-2 | **Action Figures** holds 110 products and has no subcategories | Inventory | Split by what the catalogue actually holds (for example anime figures, superhero figures, robots). Needs a look at the products first. **Approval queue.** |
| C-3 | Six category names end with a space ("Remote Control (RC) ") | API payload | The storefront trims them, so pages are unaffected. Clean in admin when convenient. |
| C-4 | H1 is the bare category name ("Remote Control (RC)") | Live page | Adding "Toys" would match how people search. It is a visible design element, so it is listed for your decision, not changed. |
| C-5 | Subcategory titles run long | "Interactive Musical Toys – Buy Online \| Musical Toys \| Khilona Junction" is 71 characters | Google truncates at about 60. A shorter template is a small code change; not made tonight because it alters 51 titles at once and should be compared against Search Console data first. |
| C-6 | Listing pages are served `private, no-store` | Live headers | See TECHNICAL_SEO_AUDIT §4. |
| C-7 | The same product can sit in an obviously wrong category | Domino train in Musical Toys | See PRODUCT_SEO_AUDIT §4. |

### Category purpose map (to keep intents distinct)

| Category | Primary intent it should own | Should not compete with |
|---|---|---|
| Remote Control (RC) | "remote control car", "rc toys for kids" | Diecast (static metal models) |
| Diecast Toys | "diecast cars", scale models, collectors | RC; Collectible Toys |
| Action Figures | "action figures", character figures | Collectible Toys (decide where anime figures live and link the other way) |
| Collectible Toys | trading cards, keychains, collector items | Action Figures |
| Musical Toys | "musical toys for babies/kids" | Baby & Toddler (cross-link, do not duplicate) |
| Educational & Learning | "educational toys", "learning toys for N year old" | STEM Toys |
| STEM Toys | "STEM toys", science and robotics kits | Educational & Learning. With 11 products this is the thinnest category; its `/explore/interest/stem` page targets the same query. Pick one as the canonical target once Search Console shows which one earns impressions. |
| Building & Construction | "building blocks" | `/explore/interest/building-blocks` (same decision as STEM) |
| Role & Pretend Play | "kitchen set", "doctor set", pretend play | Fashion Dolls |
| Fashion Dolls | dolls and doll accessories | Plush / Soft Toys |
| Plush / Soft Toys | "soft toys", "teddy bear" | Baby & Toddler |
| Baby & Toddler | "baby toys", "toys for 1 year old" | `/explore/age/0-12-months`, `/explore/age/1-3-years` (age pages should own age queries; this category should own "baby toys") |
| Outdoor & Sports | outdoor play, sports toys | — |
| Arts & Crafts | craft kits, jewellery kits | — |
| Toys & Games | no distinct intent today | Everything. See C-1. |

## 2. Brands

The brand table holds **41 brands. Only 14 have products.**

- 10 brand pages are in the sitemap; the rest are correctly excluded by the three-product gate.
- About 20 brands look like seed data and have no products: artspark, brainboost, cuddleco, funforge, galaxytoys, herocraft, littlelegends, minimech, natureplay, playverse, wonderkids, brickmaster, classictoys, joyblocks, megaminds, rainbowfun, smartplay, speedracers, startoys, tinytots. Each has a description of about 30 characters.
- `lego`, `luvlap`, `storio`, `ubuy`, `peledianstar`, `duckbaby`, `diecast` exist with no products. Listing a brand you do not stock (for example LEGO) on a brands page misleads shoppers.
- The **Khilona Junction** brand page meta description names "LEGO, Hot Wheels". The catalogue has no LEGO or Hot Wheels products. **Approval queue:** rewrite it to name what is stocked.

**Recommendation (approval queue, nothing deleted):** deactivate the brands with no products so they stop appearing in the brand filter and on `/brands`. Deactivating is reversible; deleting is not.

## 3. What changed in code tonight for listings

- Child sitemaps are cacheable (the categories sitemap took 15 s per request).
- The admin SEO page now flags active categories with no description or no meta description.
- No category copy was generated. The 13 categories with 300+ character descriptions are adequate, and the two weak ones (C-1, C-2) need a structural decision before copy.
