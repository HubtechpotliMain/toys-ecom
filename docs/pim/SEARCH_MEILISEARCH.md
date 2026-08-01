# Search — Meilisearch requirement

Phase E indexes `product_search_meta` (keywords, synonyms, hiddenKeywords, boost) into Meilisearch product documents.

## Required env vars (API / Railway)

| Variable | Purpose |
|----------|---------|
| `MEILISEARCH_HOST` | Meilisearch HTTP URL (e.g. `https://meili.example.com`) |
| `MEILISEARCH_API_KEY` | Master or search key with document write access |
| `SEARCH_ENABLED` | Set `true` to enable Meili (otherwise DB fallback search) |

## After deploy

1. Run migration `0062_product_writer_prompt.sql` (unrelated to search but same release).
2. Ensure Meili is reachable from the API service.
3. Trigger a product reindex: `POST /admin/search/reindex` or update a product (PIM lifecycle emits search sync on `product.updated`, `seo.updated`, `content.updated`).

## Indexed search-meta fields

- **Searchable:** `keywords`, `synonyms`, `hiddenKeywords`
- **Filterable / sortable:** `boost`
- **Facets (search API):** `categoryId`, `brandId`, `basePrice` returned as `facetDistribution` when Meili is enabled.

Without `MEILISEARCH_HOST`, search falls back to PostgreSQL catalog queries — facets and search-meta boosting are unavailable.
