# ADR-010 — Build → Measure → Learn

**Status:** Accepted  
**Date:** 2026-08-01  
**Context:** Growth work must not stop at merge. Shipping without measurement recreates feature creep under a new name.

## Decision

No **Growth** feature is complete when it is merged.

It is complete only when its **KPI has been measured** and a **decision** recorded: Scale · Iterate · Rollback.

### Lifecycle (mandatory for Growth)

```
Business Hypothesis
        ↓
Design
        ↓
Implementation
        ↓
Release
        ↓
Measure
        ↓
Decision  →  Scale | Iterate | Rollback
```

Most teams stop at Release. We stop at **Decision**.

### Sprint charter (one page per sprint / initiative)

Every Growth sprint begins with:

| Field | Content |
|-------|---------|
| Business goal | Outcome in plain language |
| Primary KPI | From [BUSINESS_KPI_PLAYBOOK.md](../business/BUSINESS_KPI_PLAYBOOK.md) |
| Baseline | Measured before change |
| Target | Numeric goal |
| Hypothesis | If we do X, KPI moves because Y |
| Implementation | Scope / flag / surfaces |
| Measurement window | e.g. 14 days |
| Success criteria | Keep / Scale threshold |
| Rollback criteria | When to revert or kill flag |
| Owner | Named Growth owner |

Template: [SPRINT_CHARTER.md](../business/SPRINT_CHARTER.md).

### Engineering capacity (explicit)

| Bucket | Allocation | Roadmap |
|--------|------------|---------|
| **Growth** | **70%** | [GROWTH_ROADMAP.md](../business/GROWTH_ROADMAP.md) |
| **Platform** | **20%** | [PLATFORM_ROADMAP.md](../business/PLATFORM_ROADMAP.md) |
| **Innovation** | **10%** | Spikes (AI assistant, AR preview, gift finder, smart recs) — time-boxed, no silent roadmap takeover |

Innovation explores without disrupting Growth/Platform commitments. Promote to Growth only with a KPI + hypothesis.

### Obsessive metric (Discover)

For Khilona Junction, bias attention toward:

**Search success rate**

If parents cannot find the right toy, Product Views, ATC, Orders, SEO, and satisfaction usually suffer. Prefer Discover work that moves search success unless Decision/Purchase drop-offs clearly dominate the morning dashboard.

### Completeness definition of done (Growth)

- [ ] Hypothesis + KPI on charter  
- [ ] Shipped (flagged when possible)  
- [ ] Measurement window elapsed (or early-stop rule hit)  
- [ ] Decision logged: Scale / Iterate / Rollback  
- [ ] Playbook / dashboard updated if targets change  

Merge alone ≠ done.

## Consequences

- PRs without a measurable hypothesis are incomplete Growth work.
- “We shipped it” is not a success report; “KPI moved / did not / rolled back” is.
- Platform work may complete on reliability metrics (uptime, latency) without a Growth funnel experiment — still measure Platform KPIs.

## Related

- [ADR-008](./ADR-008-post-platform-governance.md) · [ADR-009](./ADR-009-customer-experience-first.md)
- [BUSINESS_KPI_PLAYBOOK.md](../business/BUSINESS_KPI_PLAYBOOK.md)
- [FOUNDER_DASHBOARD.md](../business/FOUNDER_DASHBOARD.md)
