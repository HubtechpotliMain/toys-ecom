# ADR-007: Catalog management & config-driven Product Wizard

- **Status:** Accepted
- **Date:** 2026-08-01

## Context

Enterprise catalog ops need structure (types, sets, rules) **before** fast data entry. A wizard that hardcodes toy fields becomes a permanent maintenance tax. Employees need Shopify-like speed with Magento-like structure.

## Decision

Split concerns:

### Catalog Management (admin `/catalog/*`)

CRUD for Product Types, Attribute Groups, Attributes (`code`+name+type), Attribute Sets (+ members + brand scopes), Templates, Catalog Rules, Brand Defaults.

### Product Wizard (admin `/products/new|[id]`)

A **rendering engine**, not a business-logic engine:

```
Template → Basic → Media → Attributes (dynamic) → Variants → Pricing → Inventory
  → Content → Specs → Compliance → Gifting → SEO → Preview → Approval
```

- Every visible field, required marker, option list, and grouping comes from Types / Sets / Templates / Brand Defaults / **Catalog Rules**
- Persistent **Product Health** rail (completeness + conversion readiness)
- **Preview before Approval** (PDPView + optional storefront iframe)
- Publish gates enforced (no default `override: true`)

## Alternatives considered

| Alternative | Why rejected |
|-------------|--------------|
| Single mega-form with hardcoded sections | Cannot scale attribute variety |
| Spreadsheet import only | Poor for media/SEO/compliance; error-prone |
| External PIM UI | Split brain with our commerce stack |
| Skip Catalog Management; wizard-only | Rules/types never get maintained |

## Trade-offs

- **Pros:** New toy categories without deploys; clear admin IA; health visibility
- **Cons:** Requires seed/setup of types & rules; wizard is larger UX surface
- **Discipline:** Temptation to hardcode “just one” field — forbidden without ADR

## Future migration path

1. Keep improving wizard UX (autosave, smart missing-attr validation, media roles) **without** schema redesign
2. Pixel-perfect preview shares storefront PDP components (Phase 3)
3. Add readiness dimensions: Search Ready / AI Ready / Marketing Ready
4. Variant matrix generation via PLM options API — still config-driven

## What must never change casually

- Do **not** hardcode product-specific fields (RC range, soft-toy fabric, etc.) in wizard JSX
- Do **not** bypass Catalog Rules for convenience
- Do **not** remove Preview-before-Approval ordering
- Do **not** restore blanket publish override
- Do **not** let the wizard call the database except via admin APIs

## References

- Wizard: `apps/admin/components/products/wizard/`
- Config: `wizard-config.ts`
- Dynamic form: `apps/api/src/modules/pim/dynamic-form.service.ts`
- Catalog admin: `apps/admin/app/(dashboard)/catalog/`
