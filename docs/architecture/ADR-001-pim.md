# ADR-001: Enterprise PIM (internal catalog)

- **Status:** Accepted
- **Date:** 2026-08-01
- **Freeze:** Architecture freeze v1 (Patch 0)
- **Owners:** Platform / Catalog

## Context

Khilona Junction is a **single-seller** toy commerce platform (no marketplace sellers). Catalog employees need enterprise PIM capabilities: product types, attribute sets, templates, brand defaults, catalog rules, typed attributes, structured content, compliance, DAM-linked media, and SEO — without hardcoding RC Cars / Soft Toys / STEM fields into the admin UI.

## Decision

Adopt an **additive PIM layer** beside the live catalog (`database/src/schema/pim.ts` + Nest `modules/pim`):

- **Structure:** Product Types → Attribute Sets (+ brand scopes) → Templates → Catalog Rules → Brand Defaults
- **Product data:** Typed EAV (`product_attribute_values`), `product_content`, `product_compliance`, `product_media` (DAM), `product_seo`, `product_gifting`, `product_search_meta`, `product_intelligence`, `pim_product_extensions`
- **Canonical attribute identity:** `attributes.code` — the only identifier used in UI, rules, validation, search, AI, and APIs (no aliases)
- **Wizard:** Configuration-driven rendering engine — zero product-type-specific hardcoded field lists
- **Writes:** Whitelisted DTOs only; never spread raw request bodies into Drizzle

During cutover, **dual-write** keeps legacy `products.meta_*` / `pdp_content` / `product_images` in sync until the storefront reads exclusively from ProductView.

## Alternatives considered

| Alternative | Why rejected |
|-------------|--------------|
| Rebuild catalog schema from scratch | Too risky; live storefront depends on existing tables |
| Keep freeform `product_attributes` + `pdp_content` only | Not queryable, not rule-driven, not enterprise-scale |
| Magento/Shopify-style external PIM SaaS | Cost, lock-in, and poor fit for internal single-seller ops |
| Hardcode toy-category forms in admin | Unmaintainable; violates config-over-code |

## Trade-offs

- **Pros:** Extensible without code deploys for new attributes; clear ownership; audit-friendly; rules enforce completeness
- **Cons:** Temporary dual-write complexity; more tables; employees must use Catalog Management before the wizard feels “smart”
- **Cost:** Migration discipline (indexes/uniques required — see Patch 0 `0060`)

## Future migration path

1. Patch 0 dual-write (current) — PIM preferred, legacy mirrored
2. Phase 2 — storefront consumes ProductView only
3. Deprecate direct reads of `pdp_content` / product meta columns for PDP
4. Optionally retire orphaned `product_attributes` after EAV backfill is complete
5. Never drop PIM tables without a superseding ADR

## What must never change casually

- Do **not** remove `attributes.code` or invent parallel code aliases
- Do **not** put product-type-specific fields in wizard React components
- Do **not** redesign PIM tables for convenience — extend via sets/rules/templates
- Do **not** allow mass-assignment (`...body`) on PIM writes
- Do **not** soft-delete structure rows without filtering them from list APIs

## References

- Schema: `database/src/schema/pim.ts`
- Migration indexes: `database/drizzle/0060_pim_patch0_indexes_attribute_code.sql`
- API: `apps/api/src/modules/pim/`
- Seeds: `database/src/seeds/11-pim.ts`
