# Sidebar & Product OS Restoration Report

**Date:** 2026-07-27  
**Scope:** Phase 0–5 of Enterprise Product OS + Sidebar Restoration

## 1. Which sidebar modules were missing

Missing from nav registry / routes (vs enterprise checklist):

- Product Management subtree (Attributes, Variants, Bulk AI SEO, dedicated grouping)
- Inventory: Reservations, Transfers, Purchase Orders, Suppliers, Barcode
- Orders: Refunds, Tracking (as dedicated routes)
- Customers: Groups, Addresses
- Marketing: Campaigns, Email, Referrals
- Search Engine: Synonyms, Index, Suggestions (dedicated routes)
- Settings: Tax, Shipping, Payments, API Keys, Webhooks
- Sales: Payouts

Also **appeared missing** due to RBAC: permission-gated items vanished while `admin?.permissions` was `[]` during `/auth/me` load or failure.

## 2. Why they disappeared

1. Static `navigation.ts` never registered many enterprise modules.
2. Sidebar filtered with empty permissions → entire gated groups hidden.
3. Mis-grouping (Media/AI under System) made Product Management feel incomplete.

## 3. What was fixed

- Permission cache in Zustand + sidebar never blanks on me-lag
- Enterprise navigation IA restored
- 24+ routes/pages added
- Product Dashboard KPIs, search, quick actions
- PLM search extended (SKU/barcode/collection/tag/visibility)
- Bulk ops job polling; Bulk AI SEO page
- Brand create-in-place dialog; variants tab
- Validation duplicate SKU/slug/barcode
- `featureFlagsApi` list uses public path correctly
- Product manager seed permissions include `analytics:read`

## 4. Routes restored / added

See `apps/admin/lib/navigation.ts` groups. New pages under:

`/attributes`, `/variants`, `/bulk-ai-seo`, `/inventory/*`, `/orders/refunds`, `/orders/tracking`, `/customers/groups`, `/customers/addresses`, `/marketing/campaigns|email|referrals`, `/search-platform/synonyms|index|suggestions`, `/settings/tax|shipping|payments|api-keys|webhooks`, `/sales/payouts`

## 5. Pages rebuilt / upgraded

- Product Dashboard (Command Center)
- Products list (Saved Views + URL filters)
- Bulk Operations (polling)
- Product Wizard (brand dialog, variants step)
- Bulk AI SEO, Search synonyms/index

## 6. APIs repaired / extended

- `GET /admin/plm/dashboard` KPIs expanded
- `GET /admin/plm/products/search` filters + SKU/barcode
- Validation duplicate checks
- Feature flags list fetch path

## 7. Confirmation

Admin shell now exposes the enterprise Product Management tree and related modules with working routes. PLM happy path (dashboard → search → edit → validate → bulk/AI) is wired. Remaining inventory/marketing stubs use honest empty states with related links until full WMS/marketing APIs land — **no fake nav links without pages**.
