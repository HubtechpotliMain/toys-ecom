# Production Smoke Test — Architecture Freeze Gate

**Purpose:** Real browser / real workflow verification before tagging `architecture-freeze-v1`.  
**Not sufficient:** unit tests, typecheck, or API-only checks.  
**Rule:** **No new feature code** until this passes (fixes for blockers found here are allowed).

**Branch:** `phase-2-productview-cutover`  
**Date / tester:** _______________

Run this **as if you were the first customer and first employees** — not as an engineer checking boxes.

### Acceptance

Smoke is **not complete** until **all three personas** succeed. Then:

```
Smoke test → Fix issues → Smoke again → All green → architecture-freeze-v1
```

No shortcuts.

---

## Preconditions

- [ ] API healthy (`/v1` responding)
- [ ] Storefront loads homepage
- [ ] Admin loads (catalog / wizard accessible)
- [ ] At least one published product with variants, images, price, inventory
- [ ] Guest checkout path available (or test payment mode)
- [ ] Network tab: list/cart/wishlist payloads look like projections (`pricing.sellingPrice`, `thumbnailUrl`, nested `product` / `card`) — not flat legacy list shapes

---

## Persona 1 — Parent (highest priority)

**Mindset:** Busy parent. Child wants a toy. You do **not** know the exact product name.

| Journey | Pass |
|---------|------|
| Find a toy **without** knowing the exact name (age / gift / theme / STEM-style query or browse) | ☐ |
| Understand if it is **right for their child** (age, skills / benefits visible without hunting) | ☐ |
| **Trust** the product (brand, safety/certs, reviews, delivery, returns cues) | ☐ |
| **Add to cart** succeeds; cart shows correct price / variant | ☐ |
| **Complete checkout** (address → shipping → payment/test → order confirmation) | ☐ |

### Parent detail checks (optional depth on same session)

| Area | Pass |
|------|------|
| PDP gallery / variant / price update | ☐ |
| Delivery / ETA or graceful failure | ☐ |
| SEO title + JSON-LD present on PDP | ☐ |
| Related products render | ☐ |
| Search: filters / sort / pagination / empty state | ☐ |
| Collection or category grid + breadcrumb | ☐ |
| Wishlist add / remove (if used in journey) | ☐ |
| Cart: quantity, coupon (if available) | ☐ |

**Parent notes:** _________________________________

---

## Persona 2 — Catalog team

**Mindset:** Merchandiser creating a product alone. Hesitation = workflow problem, **not** more architecture.

| Journey | Pass |
|---------|------|
| Create a new product **without** asking another employee | ☐ |
| Complete the **wizard** smoothly (no dead ends / unclear steps) | ☐ |
| Understand **Product Health** / readiness signals | ☐ |
| **Preview** matches what customers will see (or close enough to trust) | ☐ |
| **Publish** with confidence (clear status, no mystery failures) | ☐ |

**Catalog notes:** _________________________________

---

## Persona 3 — Operations team

**Mindset:** Daily ops — price, stock, SEO, publish, recover.

| Journey | Pass |
|---------|------|
| **Update price** and see it reflected on storefront (after cache/ISR as expected) | ☐ |
| **Update stock** / inventory and see buyability reflect correctly | ☐ |
| **Update SEO** fields and verify meta/preview path | ☐ |
| **Publish a fix** (content or status change) without a deploy | ☐ |
| **Recover from a mistake** (draft / unpublish / revert path clear) | ☐ |

**Ops notes:** _________________________________

---

## Freeze decision

| Gate | Status |
|------|--------|
| Persona 1 Parent — all green | ☐ |
| Persona 2 Catalog — all green | ☐ |
| Persona 3 Ops — all green | ☐ |
| Projection shapes confirmed in Network where checked | ☐ |
| Blockers fixed and **re-smoked** | ☐ |

**Only then:**

```bash
git tag -a architecture-freeze-v1 -m "V1 platform: ProductView + pre-upload lifecycle; three-persona smoke green"
```

See also [BULK_UPLOAD_LAUNCH_GATE.md](./BULK_UPLOAD_LAUNCH_GATE.md) — bulk upload blocked until freeze.

Do **not** tag on typecheck alone.

---

## After the tag — language change

| Stop saying | Start saying |
|-------------|--------------|
| We’re building features | We’re **running experiments** |
| We shipped the page | We measured KPI X → Scale / Iterate / Rollback |

Phase 3+ items look like:

| Hypothesis | KPI | Decision window |
|------------|-----|-----------------|
| Improve Decision Experience with “Why Parents Love It” | Product view → ATC | 14 days |
| Improve search suggestions | Search success rate | 14 days |
| Add comparison table | Product view → ATC | 21 days |

Charter: [`docs/business/SPRINT_CHARTER.md`](../business/SPRINT_CHARTER.md) · ADR-010.

---

## Related

- [`docs/pim/WIZARD_MEDIA_SMOKE.md`](./WIZARD_MEDIA_SMOKE.md) — MediaResolver + WizardSaveManager + AI jobs
- [`docs/architecture/ADR-012-wizard-infrastructure-freeze.md`](../architecture/ADR-012-wizard-infrastructure-freeze.md)
- [`docs/business/FOUNDER_DASHBOARD.md`](../business/FOUNDER_DASHBOARD.md)
- [`docs/pim/POST_PLATFORM_ROADMAP.md`](./POST_PLATFORM_ROADMAP.md)
- Principle: [`docs/business/ENGINEERING_PRINCIPLE.md`](../business/ENGINEERING_PRINCIPLE.md)
