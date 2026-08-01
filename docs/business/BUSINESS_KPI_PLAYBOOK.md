# Business KPI Playbook

**Living document** — bridge between engineering and business.  
**Rule:** every Growth initiative names a KPI from this playbook; every sprint starts with a metric, not a feature list.

Related: [NORTH_STAR_METRICS.md](./NORTH_STAR_METRICS.md) · [FUNNEL_EVENTS.md](./FUNNEL_EVENTS.md) · [ADR-009](../architecture/ADR-009-customer-experience-first.md)

---

## How to use

For each KPI, keep these fields current:

| Field | Meaning |
|-------|---------|
| Why it matters | Business consequence if ignored |
| Calculation | Exact formula / event definition |
| Target | Current goal (revise with evidence) |
| Dashboard | Where founders/Growth look daily |
| Funnel stage | Visitors → … → Repeat |
| Pillar | Discover / Decide / Purchase / Delight |
| Influenced by | Features / experiences that move it |
| Owner | Platform or Growth (usually Growth) |

---

## Funnel KPIs

### Visitors → Search / browse usage

| | |
|--|--|
| **Why** | Traffic that never discovers products cannot convert |
| **Calculation** | Sessions with ≥1 search or category/collection PLP view ÷ sessions |
| **Target** | TBD (baseline after freeze) |
| **Dashboard** | Morning → Discovery |
| **Funnel** | Visitors → Search usage |
| **Pillar** | Discover |
| **Influenced by** | Nav, SEO, homepage merchandising, search entry points |
| **Owner** | Growth |

### Search success rate

| | |
|--|--|
| **Why** | Parents often search by age, gift, theme — not SKU name |
| **Calculation** | Searches with PDP click or add_to_cart within session ÷ searches with results intent (exclude bots); track zero-result rate separately |
| **Target** | TBD |
| **Dashboard** | Morning → Discovery + top failed queries |
| **Funnel** | Search usage → Product views |
| **Pillar** | Discover |
| **Influenced by** | Search UX, synonyms, facets, Meilisearch ranking, PIM attributes |
| **Owner** | Growth |

### Product views

| | |
|--|--|
| **Why** | Volume into Decision Experience |
| **Calculation** | Count of `product_viewed` |
| **Target** | Trend / category mix — not a vanity absolute |
| **Dashboard** | Morning → Discovery |
| **Funnel** | Product views |
| **Pillar** | Discover → Decide |
| **Influenced by** | Search, merchandising, SEO, recommendations, ads |
| **Owner** | Growth |

### Product view → Add to cart rate

| | |
|--|--|
| **Why** | Core **Decide** metric — Phase 3 (Decision Experience) success signal |
| **Calculation** | Sessions (or users) with `add_to_cart` after `product_viewed` on same product ÷ `product_viewed` (define session window) |
| **Target** | **18%** (initial hypothesis — revise after baseline) |
| **Dashboard** | Morning → Conversion + **top drop-off** callout |
| **Funnel** | Product views → Add to cart |
| **Pillar** | Decide |
| **Influenced by** | Decision Experience (age, skills, safety, trust), pricing, images, reviews, delivery promise, recommendations, stock |
| **Owner** | Growth |

### Add to cart → Checkout started

| | |
|--|--|
| **Why** | Cart friction and confidence to buy |
| **Calculation** | `checkout_started` ÷ carts with ≥1 `add_to_cart` (or ATC sessions) |
| **Target** | TBD |
| **Dashboard** | Morning → Conversion drop-off |
| **Funnel** | Add to cart → Checkout started |
| **Pillar** | Purchase |
| **Influenced by** | Cart UX, shipping preview, coupons, trust, stock accuracy |
| **Owner** | Growth |

### Checkout → Order completed

| | |
|--|--|
| **Why** | Payment and checkout completion |
| **Calculation** | `order_completed` ÷ `checkout_started` |
| **Target** | TBD |
| **Dashboard** | Morning → Conversion |
| **Funnel** | Checkout → Orders |
| **Pillar** | Purchase |
| **Influenced by** | Checkout UX, payments, address, COD/online, delivery promises, offers |
| **Owner** | Growth |

### Overall conversion rate

| | |
|--|--|
| **Why** | End-to-end health |
| **Calculation** | Orders ÷ sessions (or unique visitors) — document denominator in dashboard |
| **Target** | TBD + always show **top drop-off stage** |
| **Dashboard** | Morning hero |
| **Funnel** | Full |
| **Pillar** | All |
| **Influenced by** | All Growth pillars |
| **Owner** | Growth |

### Average order value (AOV)

| | |
|--|--|
| **Why** | Basket quality |
| **Calculation** | Revenue ÷ orders |
| **Target** | TBD |
| **Dashboard** | Morning → Revenue |
| **Funnel** | Orders |
| **Pillar** | Purchase / Delight |
| **Influenced by** | Bundles, recommendations, gifts, free-shipping threshold |
| **Owner** | Growth |

### Repeat purchase rate

| | |
|--|--|
| **Why** | Long-term business health |
| **Calculation** | Customers with ≥2 orders in window ÷ customers with ≥1 order |
| **Target** | TBD |
| **Dashboard** | Morning / weekly Delight |
| **Funnel** | Repeat customers |
| **Pillar** | Delight |
| **Influenced by** | Loyalty, referral, post-purchase, quality, support |
| **Owner** | Growth |

---

## Operator KPIs (still business-facing)

| Metric | Why | Target | Owner |
|--------|-----|--------|-------|
| Catalog health | Publish-ready assortment | TBD | Growth + ops |
| Products missing images / content / SEO | Blocks Decide + Discover | Drive to near-zero on movers | Growth / catalog |
| Low stock on movers | Lost Purchase | Alert threshold | Ops |
| Search zero-result rate | Discover failure | Downward | Growth |

---

## Platform KPIs (separate roadmap)

Not Growth feature success — Platform health:

| Metric | Why | Owner |
|--------|-----|-------|
| Uptime | Storefront + API availability | Platform |
| Latency (TTFB / API p95) | Perceived performance | Platform |
| Error rate | Reliability | Platform |
| Deploy / incident MTTR | Stability | Platform |
| Developer productivity (safe deploys, flag coverage) | Speed without breaking contracts | Platform |

---

## Proposal scorecard (must all be Yes)

| Question | Must be Yes |
|----------|-------------|
| Does it improve a business KPI in this playbook? | ✅ |
| Can we measure its impact (events / dashboard)? | ✅ |
| Does it preserve frozen platform contracts (ProductView, schema ADR)? | ✅ |
| Is it reversible if it fails (flags / rollback)? | ✅ |
| Is it worth the engineering cost? | ✅ |

Any **No** → redesign or deprioritize.

**Growth DoD:** Measure → Decision (Scale / Iterate / Rollback). Merge ≠ complete. See [ADR-010](../architecture/ADR-010-build-measure-learn.md) · [SPRINT_CHARTER.md](./SPRINT_CHARTER.md).

### Capacity

| Bucket | % |
|--------|---|
| Growth | 70% |
| Platform | 20% |
| Innovation | 10% |

### Obsessive metric

**Search success rate** — if parents cannot find the toy, little else compounds.

---

## Related roadmaps

- Growth: [GROWTH_ROADMAP.md](./GROWTH_ROADMAP.md)
- Platform: [PLATFORM_ROADMAP.md](./PLATFORM_ROADMAP.md)
- Founder morning view: [FOUNDER_DASHBOARD.md](./FOUNDER_DASHBOARD.md)
