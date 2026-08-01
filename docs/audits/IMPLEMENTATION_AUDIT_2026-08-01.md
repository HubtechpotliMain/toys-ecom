# Khilona Junction — Implementation Audit Report

**Auditor role:** Principal Software Architect / Technical Auditor  
**Date:** 2026-08-01  
**Method:** Codebase inspection only (schema, API, admin, storefront). Architecture docs were **not** treated as proof of implementation.  
**Branch context:** `phase-2-productview-cutover` (ProductView storefront cutover present)

**Legend**

| Mark | Meaning |
|------|---------|
| ✅ Implemented | End-to-end usable (schema + API + primary UI/consumer) |
| ⚠ Partial | Exists in schema/API or UI but incomplete, stubbed, or not wired |
| ❌ Missing | Searched codebase; could not find a working implementation |

---

## Module scores

| Module | Score (/10) | Status |
|--------|-------------|--------|
| Enterprise PIM (config + schema + API) | **8.5** | Strong foundation; wizard gaps |
| Enterprise Product Upload (wizard UX) | **6.5** | Usable for basics; many enterprise fields partial |
| Website Product Experience (PDP) | **7.0** | Core commerce works; trust/compliance/gift incomplete |
| Enterprise SEO | **7.5** | Core meta + JSON-LD + admin strong; storefront field wiring gaps |
| ProductView adoption | **9.0** | Storefront on projections; minor legacy bridges |
| AI Integration | **5.5** | SEO + basic content + alt shipped; structured writer not wired |
| Search | **6.0** | Meilisearch stack exists; optional host; searchMeta not indexed; no Meili facets |
| Product Intelligence | **7.0** | Multi-score + dashboards; search/conversion scores placeholder |
| Catalog Management (types/sets/templates/rules) | **8.5** | Admin hub + APIs implemented |
| Compliance / Legal (India) | **5.5** | Schema + partial wizard; storefront under-rendered |
| Variants / Inventory ops | **6.0** | Backend strong; wizard matrix weak |
| Media (gallery/video/PDF) | **5.5** | Images in wizard; video/PDF write gaps |
| Platform production readiness | **6.5** | Code-complete enough to smoke; freeze tag not created; ops gaps |

---

## Completion percentages (evidence-weighted)

| Metric | % | Basis |
|--------|---|--------|
| **Overall completion** | **~68%** | Weighted across upload, PDP, SEO, PV, AI, search, intelligence |
| **Platform completion** | **~78%** | Schema, PIM/PLM APIs, ProductView, events, admin catalog config |
| **Storefront completion** | **~72%** | Projection cutover + core PDP commerce; Decision Experience incomplete |
| **Growth readiness** | **~40%** | Experiment/KPI instrumentation incomplete; Decision Experience not optimized |
| **Production readiness** | **~55%** | Needs three-persona smoke + freeze; Meili config; compliance UI; catalog ops polish |

---

## STEP 2 — Product upload checklist

| Feature | Status | Evidence |
|---------|--------|----------|
| General — Brand | ✅ | `EnterpriseProductWizard.tsx` brand select; `products.brandId` |
| General — Category | ✅ | Wizard `categoryId` |
| General — Subcategory | ⚠ | Schema `products.subcategoryId` + catalog API; **wizard subcategory picker not found** |
| General — Collection | ⚠ | `collections` / `collectionProducts` + admin collections; **wizard assignment not found** |
| General — Product Type | ⚠ | PIM `productTypes` + extension API; wizard sets via **template only**, no direct picker |
| General — SKU | ⚠ | Auto-created default variant (`plm.repository`); wizard **read-only** SKU list |
| General —Slug | ⚠ | Auto `slugify` on create; **wizard slug editor not found** |
| General — Barcode | ⚠ | `productVariants.barcode` + validation; **wizard barcode input not found** |
| General — Status | ✅ | Workflow statuses + wizard badge/approval |
| General — Visibility | ⚠ | `pimProductExtensions.visibility`; **wizard control not found** |
| Media — Gallery | ⚠ | Wizard → `plmApi.setImages` → `product_images`; enterprise `productMedia` dual-path |
| Media — Videos | ⚠ | Schema `productVideos` / media role `video`; assembler reads; **wizard upload not found** |
| Media — PDF | ⚠ | `productDocuments` / `manual_pdf`; **wizard write not found** |
| Pricing (base/compare/HSN/GST) | ✅ | Wizard Basic step |
| Pricing (per-variant MRP/cost) | ⚠ | Schema + pricing API; wizard Pricing step largely **display / non-edit** |
| Inventory | ⚠ | Per-SKU adjust in wizard; multi-warehouse UI **not found** |
| Variants matrix | ⚠ | Options/generate APIs in PLM; wizard **read-only preview** |
| Dynamic Attributes | ✅ | `DynamicFormService` + `DynamicAttributeForm` + EAV save |
| Dynamic Specifications | ❌ | Table `productSpecifications` **read** in assembler; **no write API found**; wizard placeholder (“expands next”) |
| Highlights | ⚠ | Content section `key_features` / dual-write; saveable; edit-load gaps |
| Description | ✅ | `products.description` / shortDescription in wizard |
| Learning Benefits | ⚠ | Section + validation + storefront component; wizard seeds; reload gaps |
| Why Parents Love It | ⚠ | Section + storefront; same as above |
| Care Instructions | ⚠ | Schema section `care`; **wizard default seeds omit care**; PDP Care tab **hardcoded** text |
| Safety Instructions | ⚠ | Content `safety` + `compliance.safetyWarning`; partial wizard |
| Warranty | ⚠ | `productCompliance.warranty` in wizard compliance; **storefront not rendered** |
| Return Policy | ⚠ | Schema `returnPolicy`; validation checks it; **wizard form field not found**; storefront **static** copy |
| Compliance (BIS, manufacturer, etc.) | ⚠ | Schema full; wizard subset (missing `countryOfOrigin`, `returnPolicy` in form) |
| SEO (meta title/desc/focus keyword) | ✅ | Wizard SEO step + `productSeo` + dual-write |
| SEO (OG/canonical/robots in wizard) | ⚠ | Schema + DTO exist; **wizard only exposes 3 fields** |
| AI in wizard | ⚠ | AI SEO **wired**; other actions stub: *“full writer lands in Phase 2”* (`EnterpriseProductWizard.tsx` ~L410) |
| Relationships | ⚠ | Separate admin `product-relationships` + PLM API; **not in wizard** |
| Product Health | ✅ | `ProductIntelligenceService` + `ProductHealthPanel` |
| Approval | ✅ | Submit/approve/reject + queue + readiness gate |
| Preview | ✅ | `GET .../preview` ProductView + `ProductPreviewStep` |
| Publish | ✅ | Publish gates + `publishNow`; schedule/unpublish **API yes / wizard UI weak** |
| Templates / Rules / Attribute Sets | ✅ | Admin catalog hub + PIM CRUD |
| Gifting (admin) | ⚠ | Wizard gifting step exists; **storefront ignores `PDPView.gifting`** |

---

## STEP 3 — Website product page (PDP)

**Data path verified:** `apps/web/app/(shop)/products/[slug]/page.tsx` → `catalogApi.getProduct` → `StorefrontPdpResponse` (`product: PDPView`).  
**Direct DB reads in `apps/web`:** **none found** (no `@repo/database` / drizzle / prisma imports).

| Customer sees | Status | Where |
|---------------|--------|-------|
| Gallery | ✅ | `ProductGallery.tsx` via `PDPView.media` |
| Brand | ✅ | `ProductBuyBox.tsx` |
| Product name | ✅ | `ProductBuyBox.tsx` / sticky bar |
| Price | ✅ | `ProductPricing.tsx` |
| Offers | ✅ | `ProductOffers.tsx` (`StorefrontPdpResponse.offers`) |
| Variants | ✅ | `ProductBuyBox.tsx` |
| Quantity | ✅ | `ProductBuyBox.tsx` |
| Delivery | ✅ | `ProductShippingPincode.tsx` |
| Highlights | ⚠ | `ProductHighlights.tsx` — only if content present |
| Description | ✅ | Overview tab + shortDescription teaser |
| Learning Benefits | ⚠ | `ProductDevelopmentBenefits.tsx` — conditional |
| Why Parents Love It | ⚠ | `ProductWhyParentsLove.tsx` — conditional |
| Specifications | ⚠ | Specs tab maps `PDPView.specifications` (often empty — no writer) |
| Compliance | ⚠ | Safety tab: `safetyWarning` + BIS only |
| Manufacturer | ❌ | In `PDPView.compliance`; **no storefront render found** |
| Country of origin | ❌ | Same |
| Warranty | ❌ | Same |
| Reviews | ✅ | `ProductReviews.tsx` |
| Related / Recommendations | ✅ | `ProductRecommendations.tsx` via `/recommendations/*` (`CardView`) — **not** nested `PDPView.recommendations` |
| Trust badges | ⚠ | `ProductTrustStrip.tsx`; descriptions empty in adapter |
| Gift information | ❌ | `PDPView.gifting` unused on storefront |
| Return policy | ⚠ | `ProductReturnPolicy.tsx` — **hardcoded 7-day copy**, ignores compliance |
| Shipping information | ⚠ | Pincode + free-shipping threshold; no product shipping policy block |
| Care | ⚠ | Care tab **hardcoded wipe-clean copy** (`ProductTabs.tsx` L65–68), not PIM content |

---

## STEP 4 — SEO

| Capability | Status | Evidence |
|------------|--------|----------|
| Meta title / description | ✅ | `generateMetadata` → `productMeta()` from `PDPView.seo` |
| Focus keyword | ⚠ | Stored in PIM/wizard; **not emitted in storefront `<head>`** |
| Canonical | ✅ | `product.seo.canonicalUrl` or `/products/{slug}` |
| OpenGraph | ⚠ | Image + title/desc fallback; **`ogTitle`/`ogDescription` from ProductSeo not passed** |
| Twitter | ✅ | Via `buildMetadata` card defaults |
| JSON-LD Product + Offer | ✅ | `productJsonLd` on PDP page |
| Breadcrumb schema | ✅ | `breadcrumbJsonLd` |
| Review schema (aggregate) | ✅ | When ratings present |
| Review schema (individual items) | ⚠ | Builder supports; **page does not pass review items** |
| Image schema | ⚠ | Product `image` array only; no dedicated image sitemap |
| Google preview | ✅ | **Admin** wizard + SEO console — not storefront |
| SEO score | ✅ | **Admin** health / audit — not storefront |
| AI SEO | ✅ | `seo-ai.service`, bulk-ai-seo admin, wizard SEO action |
| Bulk SEO | ✅ | `apps/admin/.../bulk-ai-seo` |
| Alt text | ⚠ | Gallery alt = product name (`adapters.ts`); no per-media alt in contract |
| Slug | ✅ | Route + API |
| Robots (per product) | ⚠ | `ProductSeo.robots` exists; **`productMeta` does not pass it** |
| Sitemap | ✅ | `apps/web/app/sitemap.ts` |
| Image sitemap | ❌ | API engine supports images; **web sitemap has no `<image:image>`** |
| Fallback meta | ✅ | `fallbackMeta` |
| SEO path overrides API | ⚠ | API module exists; **web does not call `seoApi` for PDP** (uses PDPView.seo) |

---

## STEP 5 — ProductView

| Projection | Defined | Used in API | Used in storefront |
|------------|---------|-------------|-------------------|
| ProductView | ✅ `packages/types/src/product-view.ts` | ✅ Assembler | via slices |
| PDPView | ✅ | ✅ `GET /v1/products/:slug` | ✅ PDP + compare |
| SearchView | ✅ | ✅ list/search/category/brand | ✅ grids / search |
| CardView | ✅ | ✅ rails/recs/wishlist/recent | ✅ cards / wishlist |
| CheckoutView | ✅ | ✅ `CartItem.product` | ✅ cart UI nested |

**Contract:** `PRODUCT_VIEW_CONTRACT_VERSION = '1'`.

**Storefront DB table reads:** **None found.**

**Remaining legacy:**

| Item | Notes |
|------|-------|
| `adminListProducts` → `ProductListItem[]` | Admin-only bridge via `mapToProductListItems` |
| `PDPView.recommendations: ProductListItem[]` | Filled in `catalog.service` from CardView bridge; **storefront ignores**, uses CardView rec APIs |
| `ProductPagePayload` | Deprecated type; no runtime storefront consumer found |
| `ProductDetailView.tsx` | **Deleted** (file absent on disk at audit time) |

---

## STEP 6 — AI

| Capability | Status | Evidence |
|------------|--------|----------|
| AI platform / gateway | ✅ | `apps/api/src/modules/ai/gateway` |
| AI SEO (product meta) | ✅ | `seo-ai.service`, admin + wizard |
| AI SEO bulk | ✅ | Job + `bulk-ai-seo` page |
| AI Writer (name/short/description/tags) | ✅ | `product-ai.service` `POST .../product/content` |
| Highlights / FAQ / specs / learning / why parents (structured) | ⚠ | Prompts in `pim-prompts.ts`; **wizard stubs Phase 2**; **no dedicated wired service endpoint for structured sections found** |
| Alt text | ✅ | `image-ai.service` + media AI |
| Related products (AI) | ❌ | Prompt-only; relations are **rule-based** PLM |
| Recommendations (AI) | ❌ | Commerce recommendation service is catalog/co-purchase based, not AI writer |
| Content approval workflow | ✅ | AI content pending approve/reject |
| Customer AI (gift finder assist) | ⚠ | Modules under `ai/customer` exist; separate from PIM writer |

---

## STEP 7 — Search

| Capability | Status | Evidence |
|------------|--------|----------|
| Search infrastructure | ✅ | `apps/api/src/modules/search` |
| Meilisearch integration | ⚠ | `search-gateway.service.ts` — **disabled when `MEILISEARCH_HOST` empty**; DB fallback |
| Queue / sync | ✅ | `SEARCH_SYNC` + `SearchIndexService` + lifecycle publisher |
| Events | ✅ | Product lifecycle → search upsert |
| Autocomplete / suggestions | ✅ | `GET /v1/search/suggestions` |
| Synonyms | ✅ | Synonym engine + admin CRUD |
| Ranking (pin/hide/boost) | ✅ | `ranking-engine.service` |
| Search analytics | ✅ | Admin search-platform |
| Search metadata / keywords / boost (PIM) | ⚠ | Stored via PIM search-meta API; **not injected into Meili document** in index manager |
| Facets (Meili aggregation) | ❌ | Storefront filters are category PLP filters, **not Meili facet API** |
| Filters / sort | ⚠ | Present on PLP/search UX; engine path depends on Meili vs DB |

---

## STEP 8 — Product Intelligence

| Capability | Status | Evidence |
|------------|--------|----------|
| Health / overall score | ✅ | `product-intelligence.service.ts` |
| SEO / media / content / compliance / specs scores | ✅ | Computed dimensions |
| Conversion score | ⚠ | Placeholder: `conversionScore = qualityScore` |
| Search score | ⚠ | Placeholder: `searchScore = 50` |
| Dashboard | ✅ | Admin product-dashboard, readiness, validation, health panel |
| Publish gates from quality | ✅ | Workflow / publishing services |

---

## STEP 9 — Technical issues found

| Issue | Severity | Evidence |
|-------|----------|----------|
| Wizard AI non-SEO actions stubbed | High (Growth) | `EnterpriseProductWizard.tsx` L410 |
| Specs write path missing | High (Catalog) | Specs table read-only from API write perspective |
| Storefront care/returns hardcoded | Medium (Trust) | `ProductTabs.tsx`, `ProductReturnPolicy.tsx` |
| Compliance fields unused on PDP | Medium | manufacturer, country, warranty, returnPolicy |
| Gifting unused on PDP | Medium | `PDPView.gifting` |
| SEO fields not wired to `productMeta` | Medium | focusKeyword, robots, ogTitle/ogDescription |
| Compare N+1 PDP fetches | Medium | `use-compare` loads full PDPView per item |
| Nested recs still `ProductListItem[]` | Low | Frozen contract debt |
| CMS types still declare `ProductListItem[]` for rails | Low | Type drift vs CardView runtime |
| PIM searchMeta not in Meili index | Medium | Index manager gap |
| Image sitemap missing on web | Low | `sitemap.ts` URLs only |
| `architecture-freeze-v1` tag | Missing | Not present as implementation gate yet |
| Smoke test | Not executed in this audit | Docs exist; runtime not verified here |

---

## STEP 10 — Architecture vs implementation

| Area | ADR / plan intent | Actual |
|------|-------------------|--------|
| PIM Types→Sets→Rules→Templates | Accepted | ✅ Implemented (admin + API) |
| ProductView v1 projections | Frozen | ✅ Storefront adopted; ⚠ nested rec typing legacy |
| Storefront no DB reads | Required | ✅ Confirmed |
| Dual-write SEO/content | Patch 0 | ✅ `pim-dual-write.service.ts` |
| AI human-in-the-loop | ADR-005 | ✅ Drafts + approval; ⚠ writer incomplete |
| Meilisearch | ADR-003 / Phase 5 | ⚠ Code present; env-gated; UX/searchMeta incomplete |
| Decision Experience (Phase 3) | Growth roadmap | ⚠ Base PDP exists; not conversion-optimized |
| Three-persona smoke / freeze | CTO handover | ❌ Not done (process, not code) |

---

## STEP 12 — Final answers

### 1. Is Enterprise Product Upload complete?
**No.** Core path (create → attributes → SEO → approve → publish) works. **Incomplete:** subcategory/collection/visibility/slug/barcode in wizard, variant matrix editing, specifications writer, video/PDF upload, return policy / country in compliance form, non-SEO AI writer, relationships in wizard, content reload reliability.

### 2. Is Product Website complete?
**No for Decision Experience.** Core commerce PDP (gallery, price, variants, ATC, reviews, recs) works on `PDPView`. **Missing/weak for parent trust:** manufacturer, country, warranty, gift info, dynamic return/care, full compliance, rich SEO review schema.

### 3. Is Enterprise SEO complete?
**Mostly for admin generation; partial for storefront emission.** Meta + canonical + Product/Breadcrumb JSON-LD + sitemap + AI SEO exist. Gaps: focus keyword / robots / OG overrides not passed to Next metadata; image sitemap; individual review schema; per-media alt.

### 4. Is ProductView fully adopted?
**Yes for storefront read paths** (PDP/Search/Card/Checkout). **Not 100% platform-wide:** admin list bridge; nested PDP recommendations still typed as `ProductListItem[]`.

### 5. Is AI Product Writer complete?
**No.** SEO + basic product content + image alt = implemented. Structured PDP sections (highlights, FAQ, specs, learning benefits, why parents love it) = **prompts/stubs — not production-wired in wizard**.

### 6. Is Product Intelligence complete?
**Partial.** Multi-dimensional scoring + dashboards + publish gates = yes. Search/conversion dimension scores = **placeholders**.

### 7. Is Search complete?
**No.** Infrastructure + Meili client + queue + synonyms + ranking + suggestions = yes when configured. Missing: guaranteed Meili in prod config, PIM searchMeta → index, Meili facets, Phase-4 search UX excellence.

### 8. Is the platform production ready?
**Conditionally.** Codebase is advanced enough to **smoke-test**, not to claim production-complete vs FirstCry/Amazon. Blockers: three-persona smoke not run, freeze tag absent, compliance/trust PDP gaps, catalog wizard gaps, search host dependency, AI writer incomplete.

### 9. Top 20 missing / incomplete items

1. Specifications **write** API + wizard editor  
2. Variant matrix **editor** in wizard  
3. Wizard collection / subcategory / visibility / slug / barcode  
4. Video + PDF upload in wizard  
5. Structured AI writer wired (highlights/FAQ/specs/learning/why parents)  
6. Storefront render manufacturer / country / warranty  
7. Storefront use `compliance.returnPolicy` (not hardcoded)  
8. Storefront care from PIM (not hardcoded)  
9. Storefront gifting block  
10. Wire `focusKeyword` / `robots` / OG overrides into `productMeta`  
11. Pass review items into JSON-LD  
12. Image sitemap on web  
13. Per-media alt text in ProductView media  
14. Index PIM `searchMeta` into Meilisearch  
15. Meili facet aggregation for search PLP  
16. Intelligence `searchScore` / `conversionScore` real signals  
17. Compare path efficiency (avoid N× full PDP)  
18. Content sections reload on wizard edit  
19. Schedule publish / unpublish in wizard UI  
20. Three-persona smoke + `architecture-freeze-v1` (process gate)

### 10. If launched today vs FirstCry / Hamleys / Amazon / Myntra — what blocks competition?

Not “missing NestJS modules.” Competitive gaps from **this codebase**:

1. **Decision confidence** — legal/trust fields exist in PIM but parents often won’t see manufacturer/country/warranty/returns/care from data.  
2. **Discovery quality** — Meili optional; product search keywords/boost not in index; facets not Meili-class.  
3. **Assortment velocity** — catalog team still blocked on specs/variants/media roles in wizard (ops friction).  
4. **Content scale** — AI structured writer not wired → slow enrichment vs marketplace depth.  
5. **Proven conversion loop** — no freeze, no smoke, no measured Decision Experience experiments yet.  
6. **Merchandising depth** — relationships/gifting/compare polish incomplete relative to category leaders.

---

## Highest-impact next work (business, not architecture)

**Primary recommendation:** Run the **three-persona smoke test** and fix only blockers — then tag `architecture-freeze-v1`.

**Immediately after freeze (Growth / Decide KPI: view → ATC):**

1. Surface **compliance + return + care + gift** from `PDPView` on the PDP (data already exists).  
2. Wire storefront SEO fields already stored (`robots`, OG, focus keyword, review JSON-LD).  
3. Close catalog **specs write + variant editor** so catalog persona can publish complete products without workarounds.

Those three raise **parent trust** and **catalog throughput** faster than new architectural layers.

---

## Evidence anchors (key paths)

| Layer | Path |
|-------|------|
| Types | `packages/types/src/product-view.ts` |
| Assembler | `apps/api/src/modules/pim/product-view.assembler.ts` |
| Catalog PDP | `apps/api/src/modules/catalog/catalog.service.ts` (`getProduct`) |
| Wizard | `apps/admin/components/products/wizard/EnterpriseProductWizard.tsx` |
| PDP page | `apps/web/app/(shop)/products/[slug]/page.tsx` |
| PDP layout | `apps/web/components/products/pdp/ProductPageLayout.tsx` |
| SEO engine | `apps/web/lib/seo-engine.ts`, `apps/web/lib/json-ld.ts` |
| Search gateway | `apps/api/src/modules/search/engines/search-gateway.service.ts` |
| Intelligence | `apps/api/src/modules/pim/product-intelligence.service.ts` |
| AI SEO / product | `apps/api/src/modules/ai/` (`seo-ai`, `product-ai`, `image-ai`) |

---

*This audit does not certify runtime correctness. Smoke testing remains mandatory before `architecture-freeze-v1`.*
