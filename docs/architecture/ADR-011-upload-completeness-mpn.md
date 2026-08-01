# ADR-011 — Additive upload-completeness fields (MPN + spec group)

**Status:** Accepted  
**Date:** 2026-08-01  
**Context:** Pre-upload lifecycle requires barcode/GTIN (existing) and Manufacturer Part Number. Specs editor needs optional grouping without a separate specs system.

## Decision

1. **GTIN** = existing `product_variants.barcode` (no new column).
2. **MPN** = new nullable `product_variants.mpn` `varchar(100)`.
3. **Spec group** = new nullable `product_specifications.spec_group` `varchar(100)` for wizard grouping/reorder UI.

## Impact

- Assembler / CheckoutView: include `mpn` on variants when present (additive ProductView **v1.1** field on variant).
- Admin wizard: barcode labeled as Barcode/GTIN; MPN field editable.
- Specs PUT API: accept optional `group` → `spec_group`.

## Migration

`0061_upload_completeness_mpn_spec_group.sql`

## Rollback

```sql
ALTER TABLE product_variants DROP COLUMN IF EXISTS mpn;
ALTER TABLE product_specifications DROP COLUMN IF EXISTS spec_group;
```

## Non-goals

- Variant SEO table (deferred — product SEO + variant attributes).
- Separate GTIN column.
