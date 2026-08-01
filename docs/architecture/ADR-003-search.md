# ADR-003: Search architecture (async Meilisearch)

- **Status:** Accepted
- **Date:** 2026-08-01
- **Implementation phase:** Full Meilisearch pipeline = **Phase 5** (do not half-integrate)

## Context

Product saves, SEO updates, and attribute edits must stay fast. Synchronous search indexing couples write latency to Meilisearch availability and creates timeout/failure risk at scale.

## Decision

Search is **event-driven and asynchronous**:

```
Product saved / PIM write
  → Lifecycle event (fire-and-forget)
  → Queue (BullMQ search sync)
  → ProductView generated
  → Meilisearch indexed
  → Cache invalidated
  → ISR revalidated
```

- **Index source of truth:** ProductView / SearchView projection — **never** raw `products` rows forever
- **Publisher:** `SearchSyncPublisherService` (already used by catalog; PIM wired in Patch 0)
- **Product saves must never await Meili** — publish failures are logged, not thrown

Faceted search, autocomplete, synonyms, and ranking land completely in Phase 5 — not piecemeal on the storefront critical path.

## Alternatives considered

| Alternative | Why rejected |
|-------------|--------------|
| Index synchronously in the request | Blocks employees; Meili outage = failed saves |
| Index raw SQL product rows | Misses PIM content/attrs/search meta; drifts from PDP |
| Elasticsearch cluster first | Operational cost; Meilisearch fits current scale |
| Client-side Fuse.js only | Not enterprise search; no facets at catalog scale |

## Trade-offs

- **Pros:** Resilient writes; consistent documents; clear ownership of ranking/synonyms later
- **Cons:** Brief search lag after publish (eventual consistency); need dead-letter / retry discipline
- **Ops:** Redis + queue workers required in production

## Future migration path

1. Patch 0 — PIM emits upsert/delete via existing search sync publisher
2. Phase 2 — storefront search UI may still use current gateway
3. Phase 5 — complete indexer from ProductView; facets; autocomplete; synonyms; ranking; ISR hooks
4. Future hybrid: Meili keyword + embeddings (pgvector / Vectorize) without changing the event shape

## What must never change casually

- Do **not** make product save wait on Meilisearch
- Do **not** build Meili documents from ad-hoc SQL outside the ProductView assembler
- Do **not** “halfway” wire facets in storefront before Phase 5 indexer is complete
- Do **not** delete `search_sync` queue semantics without a replacement ADR

## References

- Publisher: `apps/api/src/modules/search/sync/search-sync-publisher.service.ts`
- PIM lifecycle: `apps/api/src/modules/pim/product-lifecycle.events.ts`
- Event stub: `apps/api/src/modules/pim/search-index.events.ts`
- Contract note: `docs/pim/PRODUCT_VIEW_AND_SEARCH.md`
