# ADR-012 — Product wizard infrastructure freeze

**Status:** Accepted  
**Date:** 2026-08-06  
**Context:** MediaResolver, WizardSaveManager, and async AI jobs landed as the last foundational admin catalog infrastructure. Further wizard complexity can grow faster than catalog-ops value.

## Decision

**No additional wizard infrastructure** (new orchestrators, parallel save systems, alternate media pipelines, or wizard-only frameworks) **unless required by production evidence** (incident, measured catalog-ops failure rate, or ADR-backed KPI).

Allowed without new ADR:

- Bug fixes inside MediaResolver / WizardSaveManager / AI job poll
- Copy, a11y, and small UX polish that do not add subsystems
- Wiring more consumers to MediaResolver.resolveMedia

Not allowed without ADR + production evidence:

- New wizard state machines or duplicate save indicators
- Dual-write of media to legacy tables as the primary strategy
- Long-running synchronous HTTP for AI generation from the wizard UI

## Related

- [ADR-001](./ADR-001-pim.md) — PIM
- [ADR-002](./ADR-002-productview.md) — ProductView
- [ADR-005](./ADR-005-ai.md) — AI
- [ADR-008](./ADR-008-post-platform-governance.md) — Post-platform governance

## Consequences

Engineering focus after smoke verification shifts to customer-facing growth: search, PDP decision experience, merchandising, analytics/KPIs, AI enrichment quality, bulk catalog ops.
