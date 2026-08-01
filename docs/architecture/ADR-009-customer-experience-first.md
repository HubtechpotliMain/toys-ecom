# ADR-009 — Customer Experience First

**Status:** Accepted  
**Date:** 2026-08-01  
**Context:** Platform phase complete (pending smoke + freeze). Engineering prioritization must prevent feature creep and align with parent purchase confidence.

## Decision

### Planning default

Stop opening work with “What should we build next?”

Every discussion starts with:

> **Which business metric are we trying to improve?**

No metric → no priority.

### Customer experience gate

Every **customer-facing** feature must satisfy **at least one** of:

1. Help parents **find** the right toy faster.
2. Increase **trust** before purchase.
3. Reduce purchase **friction**.
4. Improve **confidence** in product quality / suitability.
5. Increase **repeat** purchases.

If it contributes to none of these, it does not take priority — even if it is technically elegant.

### Four pillars (roadmap taxonomy)

Every Phases 3–8 item must belong to one pillar:

| Pillar | Goal |
|--------|------|
| **Discover** | Help parents find the right toy |
| **Decide** | Help parents confidently choose a toy |
| **Purchase** | Make buying effortless |
| **Delight** | Encourage repeat purchases and referrals |

If a roadmap item fits none, question it before development starts.

### Phase 3 naming

**Decision Experience** (internally). Formerly “Enterprise Product Experience / PDP.”

Customers do not buy a page — they buy confidence. Every section answers a buying question (age/skills, quality/trust, what’s in the box, delivery/returns/reviews, why buy now). First viewport must make age, skills, safety, authenticity, delivery, and value discoverable without hunting.

### Phase 3 success KPI

Do **not** measure “page completed.”

Measure:

```
product_viewed → add_to_cart → checkout_started → order_completed
```

Target playbook KPI: Product view → Add to cart (initial hypothesis **18%** — see Business KPI Playbook).

### Search success framing (Phases 4–5)

Not “Does search work?”

Ask: *Can a parent who doesn’t know the product name still find the right toy?*

Example intents the PIM must support: age, gift budget, STEM, theme (e.g. dinosaur).

## Consequences

- Feature backlog is filtered by metric + CX goal + pillar.
- Competitive advantage is defined as: best product data, discovery, product experience, ops speed, and parent trust — not feature count.
- Analytics event names are frozen early ([FUNNEL_EVENTS.md](../business/FUNNEL_EVENTS.md)).

## Related

- [ADR-008](./ADR-008-post-platform-governance.md) — schema / ProductView / KPI map
- [NORTH_STAR_METRICS.md](../business/NORTH_STAR_METRICS.md)
- [POST_PLATFORM_ROADMAP.md](../pim/POST_PLATFORM_ROADMAP.md)
