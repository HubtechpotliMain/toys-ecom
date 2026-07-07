# Product Discovery Engine

**Document:** 005.2A — Enterprise Product Discovery (Foundation)  
**Brand:** Khilona Junction

## Philosophy

Customers discover toys through **needs and experiences**, not technical taxonomies.

```
Need → Interest → Experience → Product
```

One product can belong to multiple discovery dimensions (age + interest + occasion + budget).

## Customer UI rules

- Primary navigation label: **Explore** (never "Categories" in customer-facing UI)
- Internal DB retains `categories`, `collections`, `brands` for operations
- URLs: `/explore/{type}/{slug}` for curated experiences; `/categories` remains for backward compatibility

## Hub documents

| Doc | Purpose |
|-----|---------|
| [architecture.md](./architecture.md) | System design |
| [database-impact.md](./database-impact.md) | Schema changes |
| [api-contracts.md](./api-contracts.md) | REST contracts |
| [navigation-map.md](./navigation-map.md) | Explore tree |
| [seo-strategy.md](./seo-strategy.md) | URLs and JSON-LD |
| [migration-rollout.md](./migration-rollout.md) | Rollout plan |
