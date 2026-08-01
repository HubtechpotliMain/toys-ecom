# ADR-004: SEO architecture

- **Status:** Accepted
- **Date:** 2026-08-01

## Context

SEO must be operable by catalog employees during product upload (not only as a post-publish afterthought), while remaining compatible with Next.js Metadata, JSON-LD, sitemaps, and redirects at storefront scale.

## Decision

- **Employee-facing SEO record:** `product_seo` (meta title/description, focus keyword, OG fields, score, AI flags)
- **Wizard SEO step:** live Google-style preview while typing; AI assist available; quality gates via Product Health / catalog rules (not silent `override: true`)
- **Dual-write (Patch 0):** `product_seo` → legacy `products.meta_*` until storefront SEO engine reads ProductView/seo projection exclusively
- **Custom SEO stack** (no next-seo dependency): Metadata API, JSON-LD builders, sitemap/robots, admin SeoModule for audits/redirects
- **Storefront SEO** must eventually resolve from ProductView / PDPView `seo` — one source with PDP content

Focus keyword and score are first-class; publish can be blocked by `min_seo_score` from Catalog Rules.

## Alternatives considered

| Alternative | Why rejected |
|-------------|--------------|
| next-seo / react-helmet only | Weak admin ops; poor fit for App Router Metadata |
| SEO only in CMS `seo_metadata` paths | Products need SKU-level fields + focus keyword |
| AI auto-publishes meta | Violates human-in-the-loop (ADR-005) |
| Skip SEO until after launch | Causes rewrite debt; quality gates need data early |

## Trade-offs

- **Pros:** Employees see SERP impact early; rules enforce minimum quality; AI accelerates drafts
- **Cons:** Triple storage during transition (`product_seo`, product columns, path CMS SEO)
- **Risk:** Drift if dual-write is skipped — mitigated by PimDualWriteService

## Future migration path

1. Dual-write active (current)
2. Phase 2–3 — storefront Metadata + JSON-LD from PDPView.seo
3. Collapse reads: prefer `product_seo`; treat product columns as cache of last write
4. Keep CMS `seo_metadata` for non-product paths (content pages)
5. Redirects: enforce via middleware reading redirect table (ops follow-up)

## What must never change casually

- Do **not** remove focus keyword / score from the employee workflow
- Do **not** reintroduce default `override: true` on publish for SEO gaps
- Do **not** let AI publish SEO without employee approval
- Do **not** invent a fourth SEO table for products
- Storefront must not hardcode meta strings when ProductView has seo

## References

- Schema: `product_seo` in `database/src/schema/pim.ts`
- Dual-write: `apps/api/src/modules/pim/pim-dual-write.service.ts`
- Strategy docs: `docs/seo/strategy.md`
