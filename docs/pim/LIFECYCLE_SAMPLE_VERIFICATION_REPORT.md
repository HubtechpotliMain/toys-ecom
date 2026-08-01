# Enterprise Product Lifecycle — Sample Verification Report

**Date:** 2026-08-01  
**Method:** Admin PLM/PIM APIs (same contracts as `EnterpriseProductWizard` / admin panel)  
**Script:** `scripts/lifecycle-sample-products.mjs`

## Verdict

A catalog employee can create, enrich, approve, and publish a FirstCry/Hamleys-class toy **through the admin APIs/wizard** for most enterprise fields. **Search document freshness and a few ops tables still require environment/ops setup** before declaring “zero developer intervention” for every surface.

**Architecture freeze (`architecture-freeze-v1`) is still blocked** until three-persona browser smoke is green.

---

## Sample products published

| Type | Name | Slug | Product ID |
|------|------|------|------------|
| RC Car | GalaxyToys ThunderBolt RC Race Car | `galaxytoys-thunderbolt-rc-race-car-lifecycle` | `1d17fcdd-9e3a-4966-9736-1a7f2a5bb9b2` |
| Building Blocks | BrickMaster Mega City Builder Set 500 pcs | `brickmaster-mega-city-builder-500-lifecycle` | `f3b5ab5f-d21c-44a0-8a1d-7e850fac8c89` |
| Soft Toy | CuddleCo HoneyBear Plush Soft Toy 40cm | `cuddleco-honeybear-plush-40cm-lifecycle` | `d0215d22-9e34-4487-90e3-5dfae3e6e930` |
| Board Game | ClassicToys Family Quest Board Game | `classictoys-family-quest-board-game-lifecycle` | `a7333c25-3b35-4734-88ad-9afa21096198` |

Admin login used: `admin@toyecom.com` (seed).

---

## Field verification (after fixes)

| Surface | Result |
|---------|--------|
| Storefront PDP (`GET /v1/products/:slug`) | **Pass** — name, short/long copy, SKU, specs (+ groups), content sections, BIS/returns, image alt, SEO title in ProductView |
| MPN on PDP / ProductView | **Pass after rebuild** — requires `@repo/database` dist with `product_variants.mpn` (ADR-011) |
| PIM SEO (`metaTitle`, `focusKeyword`, `twitterCard`) | **Pass** |
| Product Intelligence | **Pass** — `searchScore=91`, `conversionScore=65`; recommendations under `breakdown.recommendations` |
| Search meta (keywords/synonyms) | **Pass** (persisted) |
| Meilisearch search hits | **Partial** — Soft Toy + Board Game (+ ThunderBolt by name) hit; full reindex failed once (`localhost:7700` document write); “rc car” keyword empty until healthy reindex |
| Structured data / Next metadata | **Code wired** (OG/Twitter/robots/FAQ JSON-LD) — browser HTML not re-checked in this run (API ProductView verified) |

Initial automated run: **89 pass / 16 fail**. Failures were: MPN (stale schema), intelligence recommendations path (nested under `breakdown`), search (`search_rules` missing then Meili reindex flake).

---

## Missing mappings / manual work

### Blockers for “non-technical employee, zero developer help”

1. **`@repo/database` must be built before API uses ADR-011 `mpn`**  
   Stale `apps/api/node_modules/@repo/database/dist` omitted `mpn` from Drizzle schema → admin PATCH appeared to succeed but wrote nothing.  
   **Ops:** `pnpm --filter @repo/database build` (and ensure workspace link / restart API).

2. **Search platform tables were missing in the live DB**  
   `search_rules`, `search_sync_queue` existed in drizzle (`0032`, `0033`) but not in Postgres → `/v1/search` 500 and sync skipped. Applied manually via `scripts/fix-lifecycle-db.cjs`.  
   **Ops:** confirm all drizzle migrations applied in every environment (boot migrate alone was insufficient for these).

3. **Meilisearch reindex is fragile**  
   `POST /admin/search/reindex` failed: document write to `http://localhost:7700`. Partial index still serves some queries.  
   **Ops:** ensure Meili up with correct key; reindex after publish; monitor `search_sync_queue`.

4. **Related missing relations (warnings only, not PDP blockers)**  
   - `cx_events` — product.viewed analytics  
   - `performance_cache_invalidations` — cache audit  
   **Ops:** apply remaining migrations / seeds for CX + performance.

### Employee UX / contract gaps (not missing storefront mapping)

| Gap | Impact |
|-----|--------|
| `countryOfOrigin` max length **2** (ISO) | Wizard/API rejects `"India"` — employee must enter `IN` (or UI should map country → ISO) |
| `ageWarning` only via `compliance.extra` | Works, but not a first-class column; easy to miss in exports |
| Gifting `ageGift` is **boolean**, not age band | Age-band copy belongs in content/specs, not gifting DTO |
| `boost` must be **integer** | Decimal boost rejected by validation |
| Soft-deleted SKU/barcode still unique | Re-creating samples can 409; employee sees conflict without clear recovery |
| Publish gate | Super-admin used `override: true` when quality/completeness thresholds block; catalog role may need approval path + images (intelligence recommends 4+ gallery images) |
| Safety stock | Still Inventory list page, not wizard (documented in FIELD_PURPOSE_MAP) |

### Runtime fix shipped this session

- `WishlistModule` circular import → `forwardRef` for Catalog + ProductAnalytics (API would not boot).

---

## What a catalog employee does today (happy path)

1. Admin → Products → Enterprise wizard  
2. Create draft (name, category, brand, price)  
3. Save Basic (slug, SKU/barcode/MPN, keywords, visibility)  
4. Media (upload + alt)  
5. Specs (grouped), Content sections, Compliance (ISO COO), Gifting, SEO  
6. Pricing / inventory / dimensions  
7. Submit → Approve → Publish  
8. Confirm Intelligence scores; confirm storefront PDP + search after Meili sync  

**No developer code changes required for field entry** once schema packages are built and search DB/Meili are healthy.

---

## Remaining launch gate

| Gate | Status |
|------|--------|
| Lifecycle field purpose map | Done — `docs/pim/FIELD_PURPOSE_MAP.md` |
| Sample products published | Done (4) |
| PDP / SEO / Intelligence verified | Done (API-level) |
| Search document verified | Partial — Meili ops required |
| Three-persona browser smoke | **Not done** |
| `architecture-freeze-v1` tag | **Do not tag yet** |
| Bulk upload 5k+ | **Not safe** until smoke + Meili/migration ops green |

---

## Reproduce samples

```bash
# API running on :3001, admin seeded
node scripts/lifecycle-sample-products.mjs
```
