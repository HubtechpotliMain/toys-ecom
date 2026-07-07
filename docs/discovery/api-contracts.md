# Discovery API Contracts

Base path: `/v1`

## Public

### `GET /discovery`

Query: `?type=age` (optional)

Response:
```json
{
  "success": true,
  "data": {
    "age": [{ "id", "slug", "name", "icon", "imageUrl", "emoji" }],
    "interest": [...],
    "occasion": [...],
    "budget": [...],
    "trending": [...]
  }
}
```

### `GET /discovery/:type`

List dimensions of one type.

### `GET /discovery/:type/:slug`

Landing payload:
```json
{
  "dimension": { "type", "slug", "name", "heroTitle", "buyingGuide", "faq", "seoTitle", ... },
  "products": [ProductListItem],
  "meta": { "page", "limit", "total" }
}
```

### `GET /products?age=3-5-years`

Resolves age band slug → filters `age_min`/`age_max`.

### `GET /products?dimension=interest:stem`

Filters products linked to discovery dimension.

### `GET /categories/:slug`

Category detail + products (fixes existing web client).

### `GET /search?q=`

Unified response: `{ products, categories, brands, suggestions, trending, query, total }`

## Admin

- `GET/POST/PATCH/DELETE /admin/collections`
- `POST /admin/collections/:id/products` — `{ productId, sortOrder }[]`
- `GET/POST/PATCH /admin/discovery-dimensions`
