# Khilona Junction — Platform V1 Exit Criteria & CTO Handover

**Status:** Architecture mode → **Product mode** (handover)  
**Date:** 2026-08-01  

This is the formal exit note for Platform V1. After the criteria below are met, stop refining architecture. Run experiments. Talk to parents.

---

## Platform V1 is not complete because all code is written

The platform is complete when **all** of these are true:

| # | Criterion | Status |
|---|-----------|--------|
| 1 | **Parent** persona completes the entire shopping journey successfully | ☐ Smoke |
| 2 | **Catalog** team can create and publish products without assistance | ☐ Smoke |
| 3 | **Operations** team can manage the catalog and recover from normal business scenarios | ☐ Smoke |
| 4 | Smoke test passes end-to-end (re-smoke after fixes) | ☐ |
| 5 | Tag **`architecture-freeze-v1`** is created | ☐ |
| 6 | **ProductView v1** remains unchanged | ☐ |
| 7 | Production runs exclusively on **projection-based** read models | ☐ |

Checklist detail: [`docs/pim/PRODUCTION_SMOKE_TEST.md`](../pim/PRODUCTION_SMOKE_TEST.md).

**Until then:** no new Growth feature code — only smoke, fix blockers, re-smoke.

**Then:** Platform V1 is complete. KJ is a **product**, not a project. Speak in **experiments**, not “features.”

---

## From this point forward — buckets only

Every initiative fits one of:

```
Discover → Decide → Purchase → Delight
```

Or else:

| Bucket | Meaning |
|--------|---------|
| **Platform reliability** | Uptime, latency, security, monitoring (intentionally boring) |
| **Innovation** | Time-boxed spikes (10% capacity) |
| **Technical debt** | Risk reduction without breaking frozen contracts |

If it fits **none** of those, question it before it enters a sprint.

Roadmaps: [GROWTH](./GROWTH_ROADMAP.md) · [PLATFORM](./PLATFORM_ROADMAP.md) · Capacity 70 / 20 / 10 ([ADR-010](../architecture/ADR-010-build-measure-learn.md)).

---

## The next 12 months — measure outcomes, not outputs

### Discover
- Search success rate  
- Zero-result searches  
- Search CTR  
- Category CTR  

### Decide
- Product view → Add to cart  
- Product engagement  
- Review coverage  
- Trust badge coverage  

### Purchase
- Checkout conversion  
- Payment success rate  
- Cart abandonment  
- Average order value  

### Delight
- Repeat purchase rate  
- Referral orders  
- Returns  
- Customer satisfaction  

**None** of these are “number of features shipped.”

Playbook: [BUSINESS_KPI_PLAYBOOK.md](./BUSINESS_KPI_PLAYBOOK.md) · Morning view: [FOUNDER_DASHBOARD.md](./FOUNDER_DASHBOARD.md).

### Stop celebrating (engineering outputs)

- Number of components  
- Number of APIs  
- Number of tables  
- Number of ADRs  
- Number of releases  

The business cares about **outcomes**.

---

## Engineering culture (onboarding order)

New engineers should learn these **in order**:

1. **Customer outcomes** come before technical elegance.  
2. **Business metrics** beat feature counts.  
3. **Stable contracts** are more valuable than clever implementations.  
4. **Configuration** beats hardcoding.  
5. **Measure** before optimizing.  
6. **Experiment** before committing to permanent changes.  

One sentence: [ENGINEERING_PRINCIPLE.md](./ENGINEERING_PRINCIPLE.md).

Governance: [ADR-008](../architecture/ADR-008-post-platform-governance.md) · [ADR-009](../architecture/ADR-009-customer-experience-first.md) · [ADR-010](../architecture/ADR-010-build-measure-learn.md).

---

## After the freeze tag — V2 Wishlist

Once `architecture-freeze-v1` exists, create milestone **`V2 Wishlist`**.

- Every new idea goes **there**, not into the current sprint.  
- Every quarter, review the wishlist against **business data**.  
- Many ideas will not survive contact with real customer behavior — that is success, not failure.  

Growth work enters a sprint only with a [sprint charter](./SPRINT_CHARTER.md): hypothesis → KPI → measurement window → Scale / Iterate / Rollback.

---

## Two-year personal success criteria

Do **not** judge V1 by whether the stack eventually gained AI Writer, Meilisearch, Product Intelligence, or fancy animations.

Judge by:

| Question | Target answer |
|----------|----------------|
| Can a parent find the right toy in under a minute? | Yes |
| Does the product experience answer every important buying question? | Yes |
| Can the catalog team onboard hundreds of products efficiently? | Yes |
| Can engineering ship experiments without fear of breaking the platform? | Yes |
| Is the platform still understandable by a new engineer after two years? | Yes |

If those are yes, the architecture has done its job.

---

## The decision that matters most

Optimizing engineering around **measurable customer outcomes** — not around code or features — is harder to copy than any tech stack.

### Final operating advice

1. Run the **three-persona** smoke test.  
2. Fix **only** what the smoke test reveals.  
3. Create **`architecture-freeze-v1`**.  
4. Spend the next year talking to **parents** far more often than talking about **architecture**.  

That is how Khilona Junction stops being a software project and becomes a successful product.

---

## Canonical links

| Doc | Role |
|-----|------|
| [PRODUCTION_SMOKE_TEST.md](../pim/PRODUCTION_SMOKE_TEST.md) | V1 gate |
| [POST_PLATFORM_ROADMAP.md](../pim/POST_PLATFORM_ROADMAP.md) | Index |
| [architecture/README.md](../architecture/README.md) | ADRs |
| [README.md](./README.md) | Business docs index |
