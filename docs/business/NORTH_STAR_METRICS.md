# North Star Metrics — Khilona Junction

**Audience:** Founder / merchandising / engineering prioritization  
**Not:** Grafana host metrics, deploy logs, or Lighthouse as the morning homepage  
**Status:** Living document — wire dashboards as funnel analytics mature  

## Planning default

Every discussion starts with:

> **Which business metric are we trying to improve?**

Then: which [CX goal](../architecture/ADR-009-customer-experience-first.md) and which pillar (Discover / Decide / Purchase / Delight).

Every engineering task should improve **one** funnel step or operator metric below.

---

## Customer funnel (north star)

```
Visitors
  → Search usage
  → Product views
  → Add to cart
  → Checkout started
  → Orders
  → Repeat customers
```

| Stage | What “good” means | Pillar | Primary owners |
|-------|-------------------|--------|----------------|
| Visitors | Qualified traffic reaches storefront | Discover | Marketing / SEO |
| Search usage | Shoppers discover without knowing SKU names | Discover | Search UX (Phase 4–5) |
| Product views | Right product experience with confidence | Decide | Product experience (Phase 3) |
| Add to cart | Trust + clarity → cart | Decide → Purchase | PDP / pricing / delivery |
| Checkout started | Cart friction low | Purchase | Cart / checkout |
| Orders | Payment + fulfilment succeed | Purchase | Checkout / ops |
| Repeat customers | Trust + assortment + post-purchase | Delight | Growth (Phase 8) |

**Phase 3 success** = lift on `product_viewed` → `add_to_cart` → `checkout_started` → `order_completed` (not “page shipped”). Internal name: **Decision Experience**. Playbook target for view→ATC: see [BUSINESS_KPI_PLAYBOOK.md](./BUSINESS_KPI_PLAYBOOK.md).

---

## Morning dashboard (founder homepage)

Report **numbers + action**. Prefer drop-off callouts over vanity rates alone.

### Example pattern

| Metric | Value | Action hint |
|--------|-------|-------------|
| Conversion | 2.1% | Top drop-off: **PDP → Add to cart** → prioritize Phase 3 trust / age / delivery clarity |
| Search success | — | Failed queries → synonyms / empty-state / PIM attributes |
| Catalog gaps | — | Missing images / SEO / content on movers |

### Revenue & conversion

| Metric | Why |
|--------|-----|
| Revenue today | Cash reality |
| Orders today | Volume |
| Conversion rate + **top drop-off stage** | Where to focus next |
| Average order value | Basket quality |

### Discovery

| Metric | Why |
|--------|-----|
| Search success rate | Queries → PDP or add-to-cart |
| Top categories | Assortment demand |
| Zero-result / weak-intent queries | PIM + search UX gaps |

### Catalog operations

| Metric | Why |
|--------|-----|
| Low stock | Prevent stockouts on movers |
| Catalog health score | Publish readiness |
| Products missing content | Storytelling / trust gaps |
| Products missing SEO | Organic discovery gaps |
| Products missing images | Conversion blockers |

---

## Feature → KPI map (priority gate)

> **Feature:** _______________  
> **Metric improved:** _______________  
> **CX goal (ADR-009):** _______________  
> **Pillar:** Discover | Decide | Purchase | Delight  
> **How we measure:** _______________

| Feature | KPI | Pillar |
|---------|-----|--------|
| Enterprise Product Experience / Decision Experience | View→cart→checkout→purchase | Decide |
| Search experience | Search-to-product CTR | Discover |
| Filters | Product discovery | Discover |
| AI Writer | Catalog team productivity | Decide (data quality) |
| Meilisearch | Search success rate | Discover |
| Feature flags | Safe releases | — (platform) |
| Funnel analytics | Conversion optimization | All |

If metric / CX goal / pillar is empty, it is not the next priority.

---

## Instrumentation

Frozen event names: [FUNNEL_EVENTS.md](./FUNNEL_EVENTS.md).

Close gaps on the canonical chain; map legacy dotted events in ingest rather than proliferating synonyms.

---

## Competitive advantage (long term)

Not “more features.” Harder to copy:

1. Best product data (PIM)  
2. Best discovery (search + merchandising)  
3. Best product experience (confidence on first screen)  
4. Fastest operations (internal tools)  
5. Clearest trust signals for parents  

---

## Related

- [ADR-008](../architecture/ADR-008-post-platform-governance.md)
- [ADR-009](../architecture/ADR-009-customer-experience-first.md)
- [POST_PLATFORM_ROADMAP.md](../pim/POST_PLATFORM_ROADMAP.md)
- [PRODUCTION_SMOKE_TEST.md](../pim/PRODUCTION_SMOKE_TEST.md)
