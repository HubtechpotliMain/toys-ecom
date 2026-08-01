# Growth roadmap

**Purpose:** Almost all new feature work. Move fast under KPI + CX gates.  
**Not:** schema redesign, ProductView breaks, infra — those are [PLATFORM_ROADMAP.md](./PLATFORM_ROADMAP.md).

**Gates:** [ADR-008](../architecture/ADR-008-post-platform-governance.md) · [ADR-009](../architecture/ADR-009-customer-experience-first.md) · [BUSINESS_KPI_PLAYBOOK.md](./BUSINESS_KPI_PLAYBOOK.md)

Every initiative: **metric → hypothesis → pillar → reversible release**.

---

## Pillars

| Pillar | Primary KPI | Example initiatives |
|--------|-------------|---------------------|
| **Discover** | Search success, product views | Search UX, categories, recommendations, SEO, merchandising |
| **Decide** | Product view → add to cart | **Decision Experience**, reviews, trust badges, compare, video |
| **Purchase** | Checkout conversion | Checkout UX, payments, delivery promises, offers |
| **Delight** | Repeat purchase rate | Loyalty, referrals, gift experience, post-purchase |

---

## Phase map (Growth)

| Phase | Internal name | Pillar | Success metric |
|-------|---------------|--------|----------------|
| **3** | **Decision Experience** | Decide | `product_viewed` → `add_to_cart` → `checkout_started` → `order_completed` |
| **4** | Search experience | Discover | Search-to-product CTR; intent without SKU name |
| **5** | Meilisearch (Growth-facing ranking/UX wiring) | Discover | Search success on age / gift / STEM / theme |
| **6** | AI Writer (catalog content quality) | Decide | Content completeness / time-to-publish |
| **7** | Intelligence dashboard for managers | Decide | Gap closure on missing images/SEO/content |
| **8** | Growth loops | Delight / Purchase | Repeat rate, AOV, referral |

*(Meilisearch engine ops / index infra may be Platform; ranking rules and UX copy are Growth.)*

---

## Phase 3 — Decision Experience

Parents buy **confidence**, not a page. Every section must answer a buying question:

| Customer question | Section |
|-------------------|---------|
| Is this right for my child? | Age, learning benefits, skill development |
| Is it good quality? | Brand, materials, certifications, trust badges |
| What will I receive? | What's in the box, media, specifications |
| Can I trust this purchase? | Delivery, returns, warranty, reviews |
| Why buy now? | Stock, offers, recommendations |

If a section does not help answer a buying question, it must justify its existence or go.

**Do not** measure success as “Decision Experience shipped.” Measure funnel lift.

First screen should make age, skills, safety, authenticity, delivery, and value discoverable without hunting.

---

## Thin Growth-enabling platform work (still Growth-owned outcomes)

- Feature flags for customer-facing surfaces  
- Funnel analytics using [FUNNEL_EVENTS.md](./FUNNEL_EVENTS.md)  
- A/B on Decision Experience  

Implement flags/events carefully so Platform contracts stay frozen.

---

## Sprint ritual

1. Fill [SPRINT_CHARTER.md](./SPRINT_CHARTER.md) (KPI, baseline, target, hypothesis)  
2. Pass proposal scorecard  
3. Ship behind flag when possible  
4. Measure for the window  
5. **Decision:** Scale / Iterate / Rollback ([ADR-010](../architecture/ADR-010-build-measure-learn.md))  
6. Report KPI impact — not lines of code  
