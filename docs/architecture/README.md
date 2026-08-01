# Architecture Decision Records (ADR)

**Status:** Handover from architecture mode to **product mode**. See [CTO_HANDOVER_V1.md](../business/CTO_HANDOVER_V1.md).  
**Freeze tag:** only after [three-persona smoke test](../pim/PRODUCTION_SMOKE_TEST.md) is all green — do not tag on typecheck alone. No new Growth feature code until then.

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
| [ADR-008](./ADR-008-post-platform-governance.md) | Post-platform governance (schema / PV / KPI) | Accepted |
| [ADR-009](./ADR-009-customer-experience-first.md) | Customer experience first (pillars / CX goals) | Accepted |
| [ADR-010](./ADR-010-build-measure-learn.md) | Build → Measure → Learn (Growth DoD) | Accepted |
| [ADR-011](./ADR-011-upload-completeness-mpn.md) | Upload completeness (MPN + spec group) | Accepted |

## Freeze rules (non-negotiable)

1. **No storefront DB table reads** — Assembler → ProductView → Storefront only.
2. **No page-owned product payloads** — use PDPView / SearchView / CardView / CheckoutView.
3. **No schema changes without ADR** — problem, impact, migration, rollback (ADR-008).
4. **ProductView v1 is a public contract** — breaking → v1.1 additive or v2; never silent breaks.
5. **Every feature names a KPI** — or it is not the priority (ADR-008 + North Star).
6. **Customer-facing work needs a CX goal + pillar** — Discover / Decide / Purchase / Delight (ADR-009).
7. **Funnel event names are frozen** — [`FUNNEL_EVENTS.md`](../business/FUNNEL_EVENTS.md).
8. **Growth done = measured + decided** — Scale / Iterate / Rollback (ADR-010). Merge ≠ complete.
9. **AI never writes publish state** — Draft → Employee review → Approve → Publish.

## Related

- **CTO handover / V1 exit:** [`docs/business/CTO_HANDOVER_V1.md`](../business/CTO_HANDOVER_V1.md)
- Principle: [`docs/business/ENGINEERING_PRINCIPLE.md`](../business/ENGINEERING_PRINCIPLE.md)
- Sprint charter: [`docs/business/SPRINT_CHARTER.md`](../business/SPRINT_CHARTER.md)
- Founder dashboard: [`docs/business/FOUNDER_DASHBOARD.md`](../business/FOUNDER_DASHBOARD.md)
- Business KPI playbook: [`docs/business/BUSINESS_KPI_PLAYBOOK.md`](../business/BUSINESS_KPI_PLAYBOOK.md)
- Growth / Platform / V2 wishlist: [`docs/business/`](../business/)
- Design dual-system: [`docs/design/KHILONA_DESIGN_CONSTITUTION.md`](../design/KHILONA_DESIGN_CONSTITUTION.md)
- Overview: [`docs/architecture/overview.md`](./overview.md)
- ProductView note: [`docs/pim/PRODUCT_VIEW_AND_SEARCH.md`](../pim/PRODUCT_VIEW_AND_SEARCH.md)
