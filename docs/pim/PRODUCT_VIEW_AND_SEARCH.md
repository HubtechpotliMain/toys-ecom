# ProductView + Search Index Builder

**Authoritative ADRs:**

- [ADR-002 ProductView](../architecture/ADR-002-productview.md) — **FROZEN v1**
- [ADR-003 Search](../architecture/ADR-003-search.md)

## Contract

`PRODUCT_VIEW_CONTRACT_VERSION = '1'` in `packages/types/src/product-view.ts`.

Do **not** wire Meilisearch to raw `products` rows forever.

```
Product (PIM) → ProductView assembler → Search Index Builder → Meilisearch
```

Every storefront surface consumes projections from `@repo/types`:

| Surface | Projection |
|---------|------------|
| PDP + admin preview | `PDPView` |
| Search / collection PLP | `SearchView` |
| Rails, wishlist, related | `CardView` |
| Cart / checkout | `CheckoutView` |

## Index document fields (Phase 5)

- id, slug, name, shortName, brand, category
- searchable text from content sections + `searchMeta` keywords/synonyms/hiddenKeywords
- filterables from typed attributes + gifting occasions + age
- boost from `product_search_meta.boost` + intelligence scores

## Search Index Builder plan

| Key | Value |
|-----|--------|
| Source | ProductView assembler (not raw products table) |
| Destination | Meilisearch products index |
| Triggers | `product.published`, `product.updated`, `seo.updated`, `content.updated`, `attributes.updated` |
| Hybrid future | Meilisearch keyword + embeddings (pgvector / Vectorize) |

Full Meilisearch implementation = **Phase 5**. Product saves must never await indexing.
