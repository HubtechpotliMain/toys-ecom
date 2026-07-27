# Product OS — Operator Guide

**Khilona Junction Admin · Catalog Operating System**

Flow for catalog managers:

1. **Create** — Product Dashboard → Create product (or `/products/new`)
2. **Enrich** — Basic → Media (R2) → Variants → Pricing & stock → SEO
3. **Validate** — Validation dashboard / readiness checklist on Approval tab
4. **Approve** — Submit for approval → Approve (role `plm:approve`)
5. **Publish** — Publish when readiness ≥ configured thresholds

## Global search

Search by name, slug, SKU, barcode, or brand from Product Dashboard or Products list Saved Views.

## Bulk & AI

- **Bulk Operations** — publish/archive/delete/assign with live job polling
- **Bulk AI SEO** — generate meta drafts; humans approve via AI Platform before publish

## Sidebar

Enterprise groups: Dashboard · Product Management · Inventory · Orders · Customers · Marketing · AI · Search · Content · Sales · Settings · System.

Permissions never blank the menu while `/auth/me` loads — cached profile is used.
