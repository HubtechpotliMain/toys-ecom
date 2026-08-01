# ADR-008 — Post-platform governance (business mode)

**Status:** Accepted  
**Date:** 2026-08-01  
**Context:** Phases 0–2 delivered an enterprise commerce platform. Engineering focus shifts from foundation to customer experience and measurable business outcomes.

## Decision

### Rule 1 — No schema changes without an ADR

The database is a **business asset**. Any future schema change (tables, columns, indexes that change semantics, migrations that alter public contracts) requires:

1. Problem statement (business why)
2. Impact analysis (APIs, ProductView, admin, storefront, search)
3. Migration plan
4. Rollback plan
5. ADR update (new or superseding)

Accidental architectural drift is not acceptable.

**Exceptions (no full ADR):** typo fixes in comments, non-semantic index additions already covered by an existing ADR, seed-only changes. When in doubt, write the ADR.

### Rule 2 — ProductView v1 is a public contract

Treat ProductView like an API shipped to consumers (storefront, search, cart, future clients).

- Do not casually add/remove/rename fields on frozen projections.
- Additive, backward-compatible fields may ship as **ProductView v1.1** with an ADR note.
- Breaking changes require **ProductView v2** (parallel support or explicit migration window).
- Never silently break consumers.

Related: [ADR-002](./ADR-002-productview.md).

### Rule 3 — Every new feature must improve one KPI

Before prioritizing work, name the KPI. If none fit, deprioritize.

| Feature area | Primary KPI |
|--------------|-------------|
| Enterprise PDP | Conversion rate |
| Search experience | Search-to-product CTR |
| Filters / discovery | Product discovery (browse→PDP) |
| AI Writer | Catalog team productivity |
| Meilisearch | Search success rate |
| Feature flags | Safe releases / incident reduction |
| Funnel analytics | Conversion optimization |

North star funnel: [docs/business/NORTH_STAR_METRICS.md](../business/NORTH_STAR_METRICS.md).

## Consequences

- Default question is no longer “what’s the next architectural improvement?”
- Default question is: **“What helps a parent find the right toy faster and feel confident buying it?”**
- Effort split target: **~70% CX / merchandising / conversion**, **~30% thin platform** (flags, analytics, search infra).
- Schema and ProductView changes become rare, deliberate, and documented.

## Non-goals

- Redesigning PIM / Types / Sets / Wizard foundations
- New projection layers that bypass ProductView
- Platform complexity without a named KPI

## Related

- [ADR-009](./ADR-009-customer-experience-first.md) — CX goals and pillars
- North star: [docs/business/NORTH_STAR_METRICS.md](../business/NORTH_STAR_METRICS.md)
