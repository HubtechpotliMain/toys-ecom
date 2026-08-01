# ADR-006: Event-driven cache & invalidation flow

- **Status:** Accepted
- **Date:** 2026-08-01

## Context

Product updates touch search, CDN/ISR pages, recommendation caches, and (later) ProductView Redis caches. Synchronous fan-out in the HTTP request is fragile and slow.

## Decision

Define a single **lifecycle event flow** for product changes:

```
Product Updated (PIM / catalog write)
  → ProductView cache invalidate   (Phase 2 Redis — stubbed hooks)
  → Search sync queue              (Patch 0 → Phase 5)
  → Meilisearch index update
  → ISR / tag revalidation         (Phase 2–5 storefront)
  → Recommendations refresh        (Phase 6)
```

Implementation principles:

- **Fire-and-forget** from write paths (`ProductLifecycleEvents.emit`)
- **Never throw** to the employee/API caller if a downstream system is down
- **Idempotent** consumers (upsert by product id)
- Event names are stable: `product.updated`, `seo.updated`, `content.updated`, `attributes.updated`, `product.published`, etc.

## Alternatives considered

| Alternative | Why rejected |
|-------------|--------------|
| Invalidate everything inside the controller | Couples Nest to Next/Meili; timeouts |
| Cron full reindex only | Stale PDP/search for hours |
| DB triggers → NOTIFY only | Harder to test; still need workers |
| Storefront polls ProductView | Wasteful; poor TTFB story |

## Trade-offs

- **Pros:** Resilient; scalable; clear ops story; matches enterprise commerce patterns
- **Cons:** Eventual consistency windows; need observability on queue lag
- **Complexity:** Workers + Redis required for full fidelity

## Future migration path

1. Patch 0 — PIM emits → SearchSyncPublisher
2. Phase 2 — add ProductView cache keys + Next.js `revalidateTag('product:{id}')`
3. Phase 5 — complete Meili + ISR chain
4. Phase 6 — recommendation invalidation consumers
5. Document SLOs (e.g. search lag p95 &lt; 30s after publish)

## What must never change casually

- Do **not** await the full fan-out inside product save
- Do **not** invent per-feature ad-hoc “also ping Meili” calls outside the lifecycle emitter
- Do **not** use different product IDs in events vs ProductView
- Do **not** drop event types without a deprecation window

## References

- `apps/api/src/modules/pim/product-lifecycle.events.ts`
- `apps/api/src/modules/search/sync/search-sync-publisher.service.ts`
- Queue names: `apps/api/src/common/constants` (`QUEUE_NAMES.SEARCH_SYNC`)
