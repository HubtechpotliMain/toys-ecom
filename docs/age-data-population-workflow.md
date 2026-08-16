# Age Data Population — Audit & Workflow

Generated: 2026-08-16. Read-only analysis. No production data was modified.

---

## 1. Current State

All **77 production products** have `age_min = NULL` and `age_max = NULL` in the database.

```sql
SELECT count(*) FROM products WHERE age_min IS NULL AND deleted_at IS NULL;
-- 77 / 77
```

**Consequence**: the storefront age filter (`/products?age=3-5-years`, etc.) returns
**zero results for every age band** — silently, with no error, because the SQL overlap
condition always evaluates false when both sides are NULL.

---

## 2. How the Age System Works (as-built)

### Schema

```sql
-- database/src/schema/catalog.ts
age_min  INTEGER   -- minimum age in MONTHS (nullable)
age_max  INTEGER   -- maximum age in MONTHS (nullable)
```

### Age bands (Discovery dimensions, already seeded)

| Slug | Display name | ageMin (months) | ageMax (months) |
|---|---|---|---|
| `0-12-months` | 0–12 Months | 0 | 12 |
| `1-3-years` | 1–3 Years | 12 | 36 |
| `3-5-years` | 3–5 Years | 36 | 60 |
| `5-8-years` | 5–8 Years | 60 | 96 |
| `8-12-years` | 8–12 Years | 96 | 144 |
| `13-18-years` | Teenagers | 156 | 216 |
| `adults` | Adults & Collectibles | 216 | 999 |

The filter SQL is: `products.age_min <= bandMax AND products.age_max >= bandMin`
(overlap check, not exact-range match).

### Backend filter mapping

`apps/api/src/modules/catalog/catalog.service.ts` maps slugs to `{ ageMin, ageMax }` via
`LEGACY_AGE_SLUGS`. If the slug isn't in that map, the filter is skipped silently.

### Admin auto-suggestion

`apps/admin/components/products/wizard/DiscoveryStep.tsx` can **auto-suggest** age
dimension memberships if `ageMinMonths` and `ageMaxMonths` are passed as props.
However, **the `EnterpriseProductWizard` never passes these props** — the wizard has
no input fields for `age_min` / `age_max`. This is the root cause of the gap.

---

## 3. What Needs to Happen

Two separate data layers must be populated:

| Layer | What it is | Effect |
|---|---|---|
| `products.age_min / age_max` | Raw months stored on the product row | Powers the storefront age filter (`/products?age=…`, `/categories/toys?age=…`) |
| `discovery_dimension_products` | Membership join table | Powers the "Shop by Age" homepage section and explore pages (`/explore/age/3-5-years`) |

Both are currently empty because neither has ever been set from the admin UI.

---

## 4. Recommended Population Workflow

### Step 1 — Get the reference list

Run the read-only audit script to export all 77 products with their names and
current age data:

```bash
node database/scripts/audit-age-data.mjs
```

This writes `age-data-audit.csv` with: `id, slug, name, category, age_min, age_max`.
Fill in the `age_min_months` and `age_max_months` columns from the product packaging
or official product page. **Do not guess.**

### Step 2 — Enter age ranges in the admin UI

For each product:
1. Open **Admin → Products → [product name] → Edit**
2. On the **Details** tab, find **Age Range** (see Step 0 below — this tab needs
   the input fields added first)
3. Enter the minimum and maximum age **in months**

| Display says | Enter in months |
|---|---|
| 0–12 months | min = 0, max = 12 |
| 1–3 years | min = 12, max = 36 |
| 3–5 years | min = 36, max = 60 |
| 5–8 years | min = 60, max = 96 |
| 8+ years | min = 96, max = 999 |

### Step 3 — Confirm Discovery memberships

After saving the age range, go to the **Discovery & Merchandising** tab.
The `DiscoveryStep` widget will auto-suggest the correct age band memberships
based on the values you entered. Review and click **Save Memberships**.

### Step 4 — Verify the filter

After saving, go to `https://khilonajunction.com/products?age=3-5-years`.
Products with `age_min ≤ 60 AND age_max ≥ 36` should now appear.

---

## 5. Pre-requisite: Admin UI Gap (Code Change Required)

The `EnterpriseProductWizard` does not currently have input fields for
`age_min` / `age_max`, and the `DiscoveryStep` never receives age values.

Before Step 2 above can be done from the UI, a developer needs to:

**a) Add age range fields to the wizard.**

In `apps/admin/components/products/wizard/EnterpriseProductWizard.tsx`, add two
number inputs (labeled "Min age (months)" and "Max age (months)") to the
details/general step, bound to the product form state.

**b) Wire the values into `DiscoveryStep`.**

Change the `DiscoveryStep` call (around line 2968 in `EnterpriseProductWizard.tsx`)
from:

```tsx
<DiscoveryStep
  productId={productId}
  basePrice={basePrice}
/>
```

to:

```tsx
<DiscoveryStep
  productId={productId}
  basePrice={basePrice}
  ageMinMonths={ageMin ?? null}
  ageMaxMonths={ageMax ?? null}
/>
```

where `ageMin` / `ageMax` come from the form state in months.

**c) Ensure the API `updateProduct` endpoint saves `ageMin`/`ageMax`.**

Check `apps/api/src/modules/catalog/catalog.service.ts` → `updateProduct()` to
confirm it passes `ageMin` and `ageMax` from the request body to the DB write.
(The repository already has the schema columns; the service layer may need a
one-line addition if it's not currently forwarding these fields.)

---

## 6. Alternative: Batch Import Script

If you need to populate all 77 products at once after the reference spreadsheet is
complete, a safe batch script follows the same pattern as
`database/scripts/fix-product-canonicals.mjs`:

- Reads from the CSV you fill in (no hard-coded values)
- Dry-run by default (`CONFIRM=yes` to apply)
- Guards each UPDATE by `WHERE id = ? AND age_min IS NULL` so it won't silently
  overwrite a value that was set manually in the meantime
- Skips any row where the CSV has no data entered yet

This script does NOT exist yet — it should be written AFTER the reference CSV is
completed, not before, so there is no risk of inserting guessed or placeholder values.

---

## 7. What Must NOT Happen

- **Do not use the product name or description to infer age ranges** — toy names
  are marketing text and routinely wrong about the actual recommended age.
- **Do not copy age ranges from similar products** — age suitability is safety-relevant;
  the numbers must come from the physical product packaging or manufacturer spec sheet.
- **Do not insert seed or placeholder values** (e.g., `ageMin=36, ageMax=144` for
  everything) — the filter would "work" but return wrong results, which is worse
  than returning none.
- **Do not run any database UPDATE without the dry-run output reviewed first.**

---

## 8. Impact Once Populated

| Feature | Current | After population |
|---|---|---|
| `/products?age=3-5-years` | 0 results | Correct filtered list |
| `/categories/[slug]?age=…` | 0 results | Correct filtered list |
| Homepage "Shop by Age" | Works (dimension memberships set separately) | Confirmed accurate memberships |
| `/explore/age/3-5-years` | Shows products from join table | Shows only products whose age data matches |
| Google Merchant feed `age_group` | Missing / null | Can be derived from `ageMin`/`ageMax` |
| Product structured data `suggestedAge` | Not emitted | Can be added once data is trusted |

---

*This document covers the audit and workflow only. No production data was changed.*
