# Platform roadmap

**Purpose:** Keep the commerce platform **intentionally boring** — reliability and maintenance.  
**Cadence:** Infrequent. **Almost all** product features live on [GROWTH_ROADMAP.md](./GROWTH_ROADMAP.md).

**Rule:** Changes here generally require an [ADR](../architecture/README.md) (see ADR-008). Prefer reversible, measured ops work.

---

## In scope

| Area | Examples |
|------|----------|
| Security | Auth hardening, secrets, dependency CVEs |
| Performance | Caching, query plans, CWV budgets, CDN |
| Infrastructure | Hosting, CI, environments, capacity |
| Database | Migrations **only with ADR** — problem, impact, migrate, rollback |
| Search backend | Meilisearch cluster, index rebuild jobs, syncreliability |
| Monitoring | Uptime, latency, errors, alerts |
| Reliability | Incident response, backups, chaos/resilience |
| Technical debt | Refactors that reduce risk **without** changing public contracts |

---

## Out of scope (send to Growth)

- Customer-facing UX (Decision Experience, search UX, checkout UX)
- Merchandising, campaigns, loyalty, referrals
- New shopping features without a Platform KPI

---

## Success metrics (Platform)

| Metric | Intent |
|--------|--------|
| Uptime | Storefront + API availability |
| Latency | API p95, TTFB, LCP budgets |
| Stability | Error rate, failed jobs, cache correctness |
| Developer productivity | Safe deploys, clear contracts, low surprise breakage |

**Not** measured by feature count.

---

## Frozen contracts

Until a superseding ADR:

- ProductView **v1** public contract  
- No storefront raw table reads  
- Schema changes only via ADR + migration/rollback plan  

Freeze tag: `architecture-freeze-v1` only after [PRODUCTION_SMOKE_TEST.md](../pim/PRODUCTION_SMOKE_TEST.md).

---

## Proposal filter

Platform work still answers:

1. Does this improve uptime, latency, stability, or safe developer velocity?  
2. Does it preserve ProductView / schema contracts (or include an ADR)?  
3. Is rollback clear?  

If the real goal is conversion or discovery, it belongs on the **Growth** roadmap.
