# Phase 2 — Storefront ProductView Cutover

**Branch:** `phase-2-productview-cutover`  
**Tag:** deferred — create `architecture-freeze-v1` only after [PRODUCTION_SMOKE_TEST.md](./PRODUCTION_SMOKE_TEST.md) is all green (real browser, not typecheck)  
**Status:** Complete (architectural migration; UI preserved)  
**Next:** smoke test → freeze tag → [POST_PLATFORM_ROADMAP.md](./POST_PLATFORM_ROADMAP.md) (70% CX / 30% platform)

## Objective

Migrate the storefront to consume ProductView projections only. No schema, Product Types, Attribute Sets, or ProductView v1 field-contract redesign.

## Projection map (verified)

| Surface | Projection | Status |
|---------|------------|--------|
| PDP | `PDPView` via `StorefrontPdpResponse` | Done |
| Compare | `PDPView` (detail) + local `CompareEntry` | Done |
| Search / PLP / category / brand | `SearchView` | Done |
| Collections / homepage rails / cards | `CardView` | Done |
| Wishlist | `WishlistItem.card: CardView` | Done |
| Recommendations API | `CardView` | Done |
| Cart / checkout lines | `CartItem.product: CheckoutView` | Done |

## Rules enforced

1. Storefront never reads product tables — API-only.
2. No page invents product payloads — Assembler → ProductView → projection.
3. Public list endpoints return `SearchView` / `CardView` (not legacy `ProductListItem`).
4. Cart/wishlist nest `CheckoutView` / `CardView`.
5. UI unchanged except field-path remapping.
6. `costPrice` stripped from public projections.
7. Admin `adminListProducts` still uses deprecated `ProductListItem` bridge (admin SaaS, not storefront).

## Removed / cleaned

- Live `buildProductPagePayload` path (earlier in Phase 2).
- Web `ProductDetailView.tsx` (unused legacy PDP).
- Web `ProductListItem` / `ProductPagePayload` storefront consumers.
- Legacy recently-viewed localStorage blobs filtered on read.

## API notes

| Endpoint area | Returns |
|---------------|---------|
| `GET /v1/products` (list) | `SearchView[]` |
| Category / brand PLP | `SearchView[]` |
| Collection / featured / rails | `CardView[]` |
| Search | `SearchView[]` |
| Recommendations blocks | `CardView[]` |
| `GET /v1/products/:slug` | `StorefrontPdpResponse` |
| Cart | `CartItem.product: CheckoutView` |
| Wishlist | `WishlistItem.card: CardView` |
| Admin product list | `ProductListItem[]` (legacy bridge) |

### Residual contract note

`PDPView.recommendations` remains typed as `ProductListItem[]` in ProductView v1 (contract frozen). Storefront PDP rails fetch `/recommendations/*` which returns `CardView[]` — they do not consume the nested legacy list. Changing nested rec types to `CardView[]` is a **v1.1 contract bump**, not done in Phase 2.

## Verification checklist

- [x] PDP uses PDPView only
- [x] Search uses SearchView only
- [x] Collections / cards use CardView only
- [x] Wishlist uses CardView only
- [x] Recommendations use CardView only
- [x] Checkout / cart uses CheckoutView only
- [x] No storefront page reads product tables directly
- [x] `pnpm --filter web typecheck` clean
- [x] `pnpm --filter api typecheck` clean
- [x] Dead `ProductDetailView` removed

## Field mapping (legacy → ProductView)

| Legacy | Projection |
|--------|------------|
| `basePrice` | `pricing.sellingPrice` |
| `compareAtPrice` | `pricing.compareAtPrice` |
| `imageUrl` | `thumbnailUrl` |
| `brandName` | `brand?.name` |
| `isFeatured` | `flags.featured \|\| flags.bestSeller` |
| Cart flat fields | `item.product.*` (`CheckoutView`) |
| Wishlist flat fields | `item.card.*` (`CardView`) |

## Performance / bundle (pre-freeze)

Phase 2 is a type/payload-shape cutover, not a caching redesign. Expected:

| Signal | Expectation |
|--------|-------------|
| Query count (list) | Same pattern as `mapToSearchViews` (was already underlying the ProductListItem bridge) |
| Payload size | Slightly richer SearchView/CardView vs flat ProductListItem; still projection-scoped (no costPrice, no full PDP) |
| Bundle | Neutral — field renames; ProductDetailView deleted (small win) |
| ISR / cache keys | Unchanged TTL helpers; response JSON shape change may cold-cache once |

**Before tagging `architecture-freeze-v1`:** run Lighthouse on PDP + PLP, confirm cache hit ratio, and spot-check cart/wishlist against live API.

## Risks

1. **Clients caching old JSON** — mobile/web localStorage recently-viewed now validates CardView shape.
2. **External API consumers** of `/v1/products` list expecting `basePrice`/`imageUrl` — breaking; storefront is the intended consumer.
3. **Nested PDP recommendations type** still `ProductListItem[]` — do not use for new UI; use CardView endpoints.
4. **Admin list** still on bridge — intentional until admin catalog cutover (out of Phase 2 scope).

## After Phase 2

1. Tag `architecture-freeze-v1` when storefront + API are verified end-to-end.
2. Roadmap shifts business-focused: Phase 3 Enterprise PDP → 4 AI Writer → 5 Meilisearch → 6 Intelligence.
