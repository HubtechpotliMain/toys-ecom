# Discovery Architecture

## Components

```mermaid
flowchart TB
  Web[apps/web Explore UI] --> API[apps/api DiscoveryModule]
  API --> DB[(discovery_dimensions)]
  API --> Catalog[CatalogModule]
  API --> Redis[(Redis cache nav TTL 60s)]
  Search[SearchModule] --> Meili[Meilisearch products index]
  Admin[apps/admin] --> API
```

## Caching

| Key | TTL | Content |
|-----|-----|---------|
| `discovery:nav` | 60s | Full nav tree grouped by type |
| `discovery:{type}:{slug}` | 60s | Landing page payload |

## Landing page data flow

1. `GET /v1/discovery/:type/:slug` loads dimension CMS fields + paginated products
2. Products from `discovery_dimension_products` join, merged with rule-based age filters when `metadata.ageMin/ageMax` set
3. Web `DiscoveryLanding` renders hero, guide, PLP, FAQ, JSON-LD
