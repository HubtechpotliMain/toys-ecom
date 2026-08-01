# Architecture Decision Records (ADR)

**Status:** Architecture freeze `v1` — Patch 0 complete (2026-08).  
**Tag recommendation:** `architecture-freeze-v1` / `v1.0-enterprise-foundation`

These ADRs document decisions that must not be casually reversed. They are for the team six months or two years from now.

| ADR | Topic | Status |
|-----|--------|--------|
| [ADR-001](./ADR-001-pim.md) | Enterprise PIM | Accepted |
| [ADR-002](./ADR-002-productview.md) | ProductView projections | Accepted — **frozen v1** |
| [ADR-003](./ADR-003-search.md) | Search & Meilisearch | Accepted |
| [ADR-004](./ADR-004-seo.md) | SEO ops | Accepted |
| [ADR-005](./ADR-005-ai.md) | AI human-in-the-loop | Accepted |
| [ADR-006](./ADR-006-events.md) | Event-driven invalidation | Accepted |
| [ADR-007](./ADR-007-catalog.md) | Catalog management & config-driven wizard | Accepted |

## Freeze rules (non-negotiable)

1. **No storefront DB table reads** — Assembler → ProductView → Storefront only.
2. **No page-owned product payloads** — use PDPView / SearchView / CardView / CheckoutView.
3. **No schema redesign** unless a new ADR supersedes these.
4. **ProductView v1 is frozen** — breaking changes require ProductView v2 + parallel routes.
5. **AI never writes publish state** — Draft → Employee review → Approve → Publish.

## Related

- Design dual-system: [`docs/design/KHILONA_DESIGN_CONSTITUTION.md`](../design/KHILONA_DESIGN_CONSTITUTION.md)
- Overview: [`docs/architecture/overview.md`](./overview.md)
- ProductView note: [`docs/pim/PRODUCT_VIEW_AND_SEARCH.md`](../pim/PRODUCT_VIEW_AND_SEARCH.md)
