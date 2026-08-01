# Field Purpose Map — Enterprise Product Wizard

Every wizard field maps to at least one downstream consumer: **PDP** (storefront product page), **SEO**, **Search**, **AI**, or **Ops**.

Legend: PDP · SEO · Search · AI · Ops

---

## Template

| Field | Purpose |
|-------|---------|
| `templateId` | **Ops** — seeds attribute sets, content sections, and catalog rules for the product type |

---

## Basic

| Field | Purpose |
|-------|---------|
| `name` | **PDP** title · **SEO** meta/OG title · **Search** primary token · **AI** writer input |
| `shortName` | **PDP** compact labels · **Search** synonym context |
| `slug` | **PDP** URL · **SEO** canonical path · **Search** document id |
| `categoryId` / `subcategoryId` | **PDP** breadcrumbs · **Search** facet/filter · **SEO** category templates |
| `collectionIds` | **PDP** smart collections · **Search** curated rails |
| `productTypeId` | **Ops** attribute set binding · **AI** writer context |
| `familyId` | **Ops** PLM grouping · **Search** related-family rules |
| `visibility` | **Search** index eligibility · **Ops** publish scope |
| `searchKeywords` | **Search** hidden keywords / boost (`product_search_meta.keywords`) |
| `brandId` | **PDP** brand link · **SEO** brand in templates · **Search** brand facet |
| `basePrice` / `compareAt` | **PDP** pricing fallback · **SEO** price in meta template |
| `hsn` / `gst` | **PDP** GST display · **Ops** invoicing/compliance |
| `shortDesc` | **PDP** buy box · **SEO** meta description fallback |
| `description` | **PDP** Overview tab · **SEO** body context · **AI** writer seed |
| `featured` | **PDP** home/rails flags · **Search** featured boost |
| `defaultVariantSku` / `defaultBarcode` / `defaultMpn` | **PDP** buy box + Specs tab · **Ops** WMS/ERP identity |

---

## Media

| Field | Purpose |
|-------|---------|
| `mediaRows` (assetId, role, sortOrder) | **PDP** hero gallery · **Search** thumbnail · **Ops** DAM linkage |
| `product_images.url` | **PDP** hero (legacy path) · **SEO** OG image fallback |
| `product_images.alt` | **PDP** image accessibility · **SEO** image alt · **AI** `product.image_alt` · **Search** image context |
| AI action `alt_text` | **AI** generates alt drafts → persisted via PLM `setImages` |

---

## Attributes

| Field | Purpose |
|-------|---------|
| Dynamic `attrValues` (from Product Type / Attribute Set) | **PDP** variant options · **Search** filters/facets · **Compare** · **AI** writer variables |

---

## Variants

| Field | Purpose |
|-------|---------|
| `productOptions` (code, name) | **PDP** variant picker labels · **Ops** option matrix |
| Generated variants (SKU, attributes) | **PDP** buy box · **Cart/Checkout** line identity · **Search** variant-aware stock |

---

## Pricing

| Field | Purpose |
|-------|---------|
| `price` (sell) | **PDP** buy box · **Search** price sort/filter · **SEO** price template |
| `mrp` | **PDP** strike-through · **Ops** margin reporting |
| `compareAtPrice` | **PDP** discount badge |
| `costPrice` | **Ops** margin (admin-only ProductView) |
| Scheduled price (price, startsAt, endsAt) | **PDP** promo pricing · **Ops** campaign windows via `scheduled_variant_prices` |

---

## Inventory

| Field | Purpose |
|-------|---------|
| Stock qty (adjust) | **PDP** in-stock badge · **Cart** availability · **Search** in-stock filter |
| `lowStockThreshold` | **PDP** "Only N left" badge · **Ops** low-stock alerts (Inventory dashboard) |
| `weightGrams` | **Ops** shipping rate calculation |
| `lengthCm` / `widthCm` / `heightCm` | **Ops** package dimension / courier rate calculation |
| Default warehouse label (read-only) | **Ops** context — stock movements target default warehouse |

> **Note:** `safetyStock` bulk grid is managed on the **Inventory module list page** (`/inventory`), not in the wizard.

---

## Content

| Field | Purpose |
|-------|---------|
| `key_features` | **PDP** Features tab highlights |
| `why_parents_love` | **PDP** content sections / gift narrative |
| `learning_benefits` | **PDP** educational content blocks |
| `skills` | **PDP** skill tags · **Search** enrichment |
| `safety` | **PDP** Safety tab |
| `care` | **PDP** Care tab |
| `box_contents` | **PDP** "What's included" |
| `faqs` | **PDP** FAQ section · **SEO** FAQ JSON-LD |
| AI `generate_complete` | **AI** drafts all content sections + specs + SEO + search meta + image alts |

---

## Specifications

| Field | Purpose |
|-------|---------|
| `specKey` / `specValue` | **PDP** Specs tab rows |
| `group` (specGroup) | **PDP** Specs tab grouped headings |
| AI `specs` | **AI** suggests specification rows |

---

## Compliance

| Field | Purpose |
|-------|---------|
| `countryOfOrigin` / `manufacturer` / `importer` / `packer` | **PDP** Safety tab · **Ops** legal labeling |
| `bisNumber` | **PDP** Safety tab · **PDP** trust strip (BIS badge) |
| `safetyWarning` / `ageWarning` | **PDP** Safety tab · **PDP** compliance block |
| `warranty` / `returnPolicy` | **PDP** return policy section |
| `licenseNumber` / `customerCare` | **Ops** regulatory records |

---

## Gifting

| Field | Purpose |
|-------|---------|
| `giftOccasions` | **PDP** gift section · **Search** gift-finder signals |
| `ageGift` / `genderNeutral` / `giftWrap` / `giftMessage` | **PDP** gift merchandising (when enabled) |

---

## SEO

| Field | Purpose |
|-------|---------|
| `metaTitle` | **SEO** `<title>` · **Search** snippet title |
| `metaDescription` | **SEO** meta description · **Search** snippet body |
| `focusKeyword` | **SEO** keywords meta · **AI** SEO scoring |
| `canonicalUrl` | **SEO** canonical link |
| `ogTitle` / `ogDescription` | **SEO** Open Graph · **Twitter** title/description fallback |
| `robots` | **SEO** robots directive |
| `twitterCard` | **SEO** Twitter card type (`summary_large_image`, etc.) |
| AI `seo` / `improve_seo` | **AI** drafts meta fields (HITL approval path) |

---

## Preview & Approval

| Field | Purpose |
|-------|---------|
| Preview viewport | **Ops** pre-publish PDP validation |
| Health / completeness scores | **Ops** publish gate · **AI** quality signals |
| Approval workflow | **Ops** governance before live PDP |

---

## Cross-cutting ProductView contract

All persisted fields above assemble into **ProductView v1** (`product-view.assembler.ts`) consumed by:

- **Storefront PDP** — `catalogApi.getProduct` → `PDPView`
- **Search index** — Meilisearch document from ProductView + search meta
- **AI services** — writer, SEO, alt text, complete product
- **Admin ops** — inventory, pricing schedules, PLM health, bulk operations
