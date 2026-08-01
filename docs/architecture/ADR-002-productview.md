# ADR-002: ProductView projections (frozen v1)

- **Status:** Accepted — **FROZEN v1**
- **Date:** 2026-08-01
- **Contract version:** `PRODUCT_VIEW_CONTRACT_VERSION = '1'` (`packages/types/src/product-view.ts`)
- **API:** Served under global prefix `/v1`

## Context

Every storefront surface historically risked inventing its own product payload (`ProductPagePayload`, ad-hoc joins, page-local shapes). That creates over-fetch, drift, and bugs when PIM fields evolve.

## Decision

**One read model.** All consumer surfaces project from a single assembled **ProductView**:

```
Assembler → ProductView
              ├─ PDPView        (PDP + admin preview)
              ├─ SearchView     (search / PLP)
              ├─ CardView       (rails, wishlist, related)
              └─ CheckoutView   (cart / checkout lines)
```

### Freeze rules (Phase 2+)

1. **Storefront never reads database tables directly** for product display.
2. **No page builds its own product payload** — always Assembler → projection.
3. **Public projections must not include `costPrice`** (or other internal cost fields).
4. Breaking changes require **ProductView v2** (parallel types + routes), not silent field renames.

Helpers: `toPDPView`, `toSearchView`, `toCardView` in `@repo/types`.

## Alternatives considered

| Alternative | Why rejected |
|-------------|--------------|
| Keep `ProductPagePayload` as SSOT forever | Diverges from PIM; duplicate assemblers |
| GraphQL with client-chosen fields only | Overkill for team size; still needs a canonical server model |
| Return full ProductView everywhere | Over-fetch; hurts PLP/card performance |
| Per-page Nest “mapper” services | Same problem under another name |

## Trade-offs

- **Pros:** One source of truth; smaller payloads per surface; easier caching; preview = same contract as PDP
- **Cons:** Assembler must stay complete; Phase 2 cutover work to retire `buildProductPagePayload`
- **Versioning cost:** v2 means dual support until clients migrate

## Future migration path

1. Phase 2 — storefront PDP/collections/cards call ProductView / projections
2. Retire or thin-wrap `CatalogService.buildProductPagePayload`
3. Admin preview continues to use `PDPView` (iframe + shared components in Phase 3)
4. If a breaking change is unavoidable: introduce `/v2` + `PRODUCT_VIEW_CONTRACT_VERSION = '2'` with an ADR-002b

## What must never change casually

- Do **not** rename/remove v1 fields without a v2
- Do **not** add `costPrice` back to PDPView / SearchView / CheckoutView
- Do **not** let `apps/web` import Drizzle schemas or query `products` for rendering
- Do **not** invent a sixth “SpecialPageView” without projecting from ProductView
- Treat ProductView like a **public API** — review changes like breaking API changes

## References

- Types: `packages/types/src/product-view.ts`
- Assembler: `apps/api/src/modules/pim/product-view.assembler.ts`
- Routes: `GET /v1/admin/pim/products/:id/view`, `.../preview`
- Note: `docs/pim/PRODUCT_VIEW_AND_SEARCH.md`
