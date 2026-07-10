# Khilona Junction — Storefront Blueprint

**Official Customer Storefront Architecture**

*Version 1.3*

---

## Document Authority

| Document | Role |
|----------|------|
| **[VISION.md](./VISION.md)** | Strategic north star — homepage §27, PDP §28, commerce §29 |
| **[02_BRAND_GUIDELINES.md](./02_BRAND_GUIDELINES.md)** | IA §26, naming §27–28, homepage rules §29 |
| **[03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md)** | Spacing, breakpoints, containers |
| **[04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md)** | Type hierarchy per page |
| **[05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md)** | Surfaces, CTAs, trust colours |
| **[08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md)** | Animation per flow |
| **[10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md)** | Image standards, `srcset`, alt |
| **[11_COMPONENT_LIBRARY.md](./11_COMPONENT_LIBRARY.md)** | Component inventory & specs |
| **[14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md)** | Page structure, section rhythm, CWV layout |
| **[15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md)** | Breakpoints, device matrix |
| **[16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md)** | WCAG 2.2 AA, CI gates |
| **[docs/seo/strategy.md](./seo/strategy.md)** | URLs, meta, structured data |
| **[docs/discovery/navigation-map.md](./discovery/navigation-map.md)** | Explore routes |
| **[docs/product/vision.md](./product/vision.md)** | Experience principles, flows |
| **17_STOREFRONT_BLUEPRINT.md** (this document) | **Complete storefront architecture** |
| **[18_ADMIN_BLUEPRINT.md](./18_ADMIN_BLUEPRINT.md)** | Internal admin counterpart — ops, RBAC, bulk |

**Rules:**

1. This document defines **what** each page does — not visual styling (see design system docs).
2. If this document conflicts with **VISION.md**, VISION wins.
3. Never duplicate token values, colour tables, or component API specs — cross-reference [Design Token References](#design-token-references).
4. Railway language is **grammar** — [02_BRAND_GUIDELINES.md §21](./02_BRAND_GUIDELINES.md#21-railway-design-language).

**Audience:** Product, design, engineering, QA, analytics, AI agents.

**Application:** `apps/web` — Next.js App Router storefront.

**Document class:** Enterprise Product Specification (EPS) v1.3 — complete storefront architecture with state machines, NFRs, API policy, and quick-reference appendices.

---

# Design Token References

When this document mentions spacing, typography, colour, motion, or layout values, use the **canonical token docs** — never hardcode or redefine here.

| Need | Document | Section |
|------|----------|---------|
| Spacing scale (`comfort`, `breathe`, `hero`) | [03_DESIGN_TOKENS.md §4](./03_DESIGN_TOKENS.md#4-spacing-tokens) | Spacing tokens |
| Breakpoints, containers, grid | [03_DESIGN_TOKENS.md §13–14](./03_DESIGN_TOKENS.md#13-breakpoints) | Breakpoints & grid |
| Section padding `py-16 md:py-24` | [14_LAYOUT_SYSTEM.md §Section Rhythm](./14_LAYOUT_SYSTEM.md#section-rhythm) | Layout rhythm |
| Typography roles, scale, measure | [04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md) | Full type system |
| INR currency display | [04_TYPOGRAPHY.md §Numbers](./04_TYPOGRAPHY.md#11-numbers--data) | Numbers & data |
| Surfaces, CTAs, trust colours | [05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md) | Colour architecture |
| Focus rings, contrast pairs | [05_COLOR_SYSTEM.md §9](./05_COLOR_SYSTEM.md#9-accessibility) | Accessibility |
| Motion presets (`swift`, `gentle`) | [08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md) | Motion tokens |
| Icons (24px grid) | [13_ICON_SYSTEM.md](./13_ICON_SYSTEM.md) | Icon system |
| Image aspect ratios | [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md) | Photography |
| z-index, sticky layers | [14_LAYOUT_SYSTEM.md §Sticky](./14_LAYOUT_SYSTEM.md#sticky--floating-elements) | Sticky elements |

**Code source:** `packages/config/tokens/` · Runtime: `packages/ui/src/globals.css`

**Rule:** Page blueprints reference tokens by **semantic name** (e.g. `surface-cloud`, `joy-500`) — lookup values in docs above.

---

# Storefront Philosophy

The Khilona Junction storefront is a **curated station**, not a SKU warehouse.

| Principle | Application |
|-----------|-------------|
| **One product feeling** | Homepage → checkout share layout rhythm — [14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md) |
| **Photography is the product** | PDP and cards lead with imagery — [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md) |
| **Passion before age** | Discovery by interest first; age second — [VISION.md §27](./VISION.md#27-homepage-philosophy) |
| **Trust at decision points** | Safety, authenticity, delivery adjacent to buy |
| **Guest-first commerce** | Checkout without forced account |
| **Journey, not logistics** | Post-purchase = station stops — [02_BRAND_GUIDELINES.md §26](./02_BRAND_GUIDELINES.md#26-information-architecture--navigation-philosophy) |
| **Mobile is primary** | 375px design canvas — [15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md) |
| **Performance is trust** | CWV budgets are ship requirements — [14_LAYOUT_SYSTEM.md §Layout Performance](./14_LAYOUT_SYSTEM.md#layout-performance) |

**Anti-philosophy:** Marketplace clutter, fake urgency, discount-first homepage, railway pun overload, mascot in checkout.

---

# Customer Journey

```text
Visitor
    ↓
Search / Explore
    ↓
Discovery (Homepage · Platforms · Editorial)
    ↓
Collection / Category / Brand
    ↓
Product (PDP)
    ↓
Cart
    ↓
Checkout
    ↓
Order Success
    ↓
Account · Journey Tracking
    ↓
Repeat Purchase
```

| Stage | Emotional goal | System goal |
|-------|----------------|-------------|
| Visitor | "This looks premium" | LCP < 2.5s; brand in 3s |
| Search | "It understood me" | Results < 300ms perceived |
| Discovery | "I found my platform" | ≤ 3 clicks to product |
| Collection | "Curated for me" | Filter + sort without friction |
| Product | "I trust this" | Gallery + trust + buy box |
| Cart | "Still in control" | Optimistic updates |
| Checkout | "Fast and safe" | Guest + UPI; minimal steps |
| Success | "It worked" | Clear confirmation + Journey link |
| Account | "I'm remembered" | Orders, addresses, wishlist |
| Repeat | "Welcome back" | Personalization, saved address |

**Golden rule (every screen):** [VISION.md §24](./VISION.md) — One Hero, One Story, One CTA, One Emotion, One Goal.

---

# Emotional Journey

The functional journey maps **routes**. The emotional journey maps **feelings** — essential for marketing, UX copy, and research.

```text
Visitor
    ↓
Curious        "What is this place?"
    ↓
Inspired       "I want something like that"
    ↓
Confident      "This is safe and right for us"
    ↓
Excited        "I'm buying it"
    ↓
Satisfied      "That was easy"
    ↓
Loyal          "I'll come back"
```

| Emotion | Functional stage | Design response | Copy tone |
|---------|------------------|-----------------|-----------|
| **Curious** | Visitor · Discovery | Premium hero; calm layout | Warm, inviting — "The Station of Joy" |
| **Inspired** | Search · Collection | Editorial platforms; photography | Passion-first — "Find your platform" |
| **Confident** | PDP · Trust sections | Safety, reviews, authenticity near CTA | Reassuring — certifications, returns |
| **Excited** | Cart · Checkout | Fast, optimistic UI; guest checkout | Clear, calm — no pressure tactics |
| **Satisfied** | Order success · Journey | Confirmation + tracking | Grateful — "Your journey begins" |
| **Loyal** | Account · Repeat | Personalization; saved preferences | Familiar — "Welcome back" |

**Marketing note:** Campaigns should target one emotional stage — awareness (Curious), consideration (Inspired/Confident), conversion (Excited), retention (Loyal).

**UX note:** Never skip **Confident** — rushing from Inspired to Excited without trust erodes premium positioning.

**Research note:** Session recordings tagged by emotional stage improve funnel diagnosis more than page-level bounce alone.

---

# Personalization Layer

Personalization adapts the storefront by **identity, behaviour, and persona** — without breaking the canonical layout.

```text
Guest
    ↓ Trending · Best Sellers · Editorial defaults

Logged In
    ↓ Recommendations · Wishlist · Order history signals

Returning Customer
    ↓ Continue Journey · Recently viewed · Reorder

Collector Persona
    ↓ Premium Collection · Collector's Corner · Limited editions

Parent Persona
    ↓ Age Collection · Safety-first · Gift guides
```

| Layer | Signal source | Homepage impact | PLP / PDP impact |
|-------|---------------|-----------------|------------------|
| **Guest** | None; geo optional | Trending, bestsellers, passion grid | Popular sort; no "for you" |
| **Logged in** | Account ID, browse session | Personalized rail + trending fallback | "Recommended for you" |
| **Returning** | Orders, wishlist, views | "Continue your journey" module | Recently viewed; reorder CTA |
| **Collector** | Self-select or behaviour (AOV, category affinity) | Collector's Corner prominence | Provenance, specs, premium rail |
| **Parent** | Age band preference, gift history | Shop by Age elevated | Age/safety badges first |

### Personalization Rules

| Rule | Rationale |
|------|-----------|
| Layout order **never** changes — only content within slots | [VISION.md §27](./VISION.md#27-homepage-philosophy) canonical sequence |
| Guest experience must feel complete | No "login to see homepage" |
| Persona is **inferred + optional self-select** | Don't force quiz on arrival |
| Safety filters always enforced server-side | Age compliance non-negotiable — [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md) |
| Fallback to editorial always | Cold-start = trending + editor's picks |

**API (future):** `GET /v1/personalization/homepage`, `GET /v1/personalization/recommendations`  
**Feature flag:** `recommendations` — see [Feature Flags](#feature-flags).

---

# Offline Behaviour

India's mobile commerce runs on **variable connectivity**. The storefront must degrade gracefully — not fail silently.

```text
Poor Internet
    ↓
Cached Homepage (shell + last hero)
    ↓
Retry Banner ("Connection slow — retrying")
    ↓
Offline Wishlist (local queue)
    ↓
Reconnect → Sync cart · wishlist · session
```

| State | User sees | System behaviour |
|-------|-----------|------------------|
| **Online** | Full experience | Normal API calls |
| **Slow** | Skeleton longer; retry banner | Exponential backoff; optimistic UI holds |
| **Offline** | Cached homepage; read-only browse | Service worker cache — [Future] |
| **Reconnect** | Toast "You're back online" | Sync wishlist queue; refresh cart |

### Offline-Capable Features (Phased)

| Feature | Phase | Storage |
|---------|-------|---------|
| Cached homepage shell | 1 | ISR + CDN |
| Retry banner on API fail | 1 | Client state |
| Recent searches offline | 2 | `localStorage` |
| Wishlist queue offline | 2 | `localStorage` → sync on login |
| Cart persistence guest | 1 | Session cookie + server |
| PDP browse from cache | 3 | Service worker — visited PDPs only |

### Offline UX Rules

| Rule | Detail |
|------|--------|
| Never block cached content with spinner | Show stale + timestamp |
| Checkout requires connection | Clear message — cannot pay offline |
| Retry is always user-visible | Banner, not silent infinite retry |
| Sync conflicts | Server wins on price/stock; merge qty |

> **Global resilience:** [Error Recovery Architecture](#error-recovery-architecture)

**Engineering note:** `navigator.onLine` is unreliable — use failed fetch + timeout detection.  
**Analytics:** `offline_detected`, `retry_success`, `sync_conflict`

---

# Experimentation Framework

A/B and multivariate tests will run on high-impact surfaces. Document before coding to prevent ad-hoc experiments.

### Experiment-Ready Surfaces

| Surface | Variable examples | Primary metric |
|---------|-------------------|----------------|
| **Homepage hero** | Image, headline, CTA copy | Hero CTR → PLP |
| **Collections row** | Order, card style, count | Platform click-through |
| **Primary CTA** | "Shop now" vs "Explore platforms" | Click rate |
| **Recommendations** | Algorithm A vs B vs editorial | ATC from rail |
| **PDP buy box** | Trust placement, CTA colour (token-safe) | ATC rate |
| **Checkout** | Step order, guest emphasis | Completion rate |

### Experiment Lifecycle

```text
Hypothesis → Blueprint update (if structural) → Feature flag → 50/50 split → Measure → Ship winner
```

| Rule | Detail |
|------|--------|
| One experiment per surface at a time | Avoid interaction effects |
| Minimum sample | Product-defined; no peeking |
| Losing variant retires | No permanent forks |
| Accessibility unchanged | Variants must pass [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md) CI |
| Performance unchanged | No variant may regress CLS/LCP budget |

**Tooling (future):** GrowthBook, LaunchDarkly, or custom — assignment via edge middleware.  
**Analytics:** All events include `experiment_id`, `variant_id`.

---

# Feature Flags

Feature flags decouple **release** from **exposure**. Engineering ships dark; product enables progressively.

| Flag | Default (v1) | Stage | Surfaces |
|------|--------------|-------|----------|
| `ai_search` | **OFF** | Phase 4 | Search overlay |
| `recommendations` | **OFF** → ON | Beta | Homepage, PDP, cart rails |
| `personalization` | **OFF** | Beta | Homepage modules |
| `gift_cards` | **OFF** | Beta | `/gift-cards`, checkout |
| `ar_view` | **OFF** | Experimental | PDP gallery |
| `compare_products` | **OFF** | Beta | PDP, PLP |
| `ai_shopper` | **OFF** | Experimental | Global assistant |
| `offline_wishlist_sync` | **OFF** | Beta | Wishlist |
| `one_click_checkout` | **OFF** | Experimental | Checkout |

### Flag States

| State | Meaning |
|-------|---------|
| **OFF** | Code deployed; UI hidden; API returns 404 or fallback |
| **BETA** | Enabled for staff + % rollout |
| **ON** | General availability |
| **EXPERIMENTAL** | Internal only; no SLA |

### Flag Rules

| Rule | Detail |
|------|--------|
| Every flag has owner + expiry review date | Prevent flag debt |
| Fallback UX always defined | OFF = editorial/trending default |
| Flags checked server-side for API | Client hide is not security |
| Blueprint updated when flag → ON | Permanent spec |

**Storage:** `packages/config` or env + remote config service (future).

---

# Recommendation Engine Architecture

Recommendations are a **first-class subsystem** — not an afterthought rail. This section defines slots, logic, and fallback for every surface.

```text
Homepage
    ↓ Trending · Personalized · Continue Journey

PDP
    ↓ Related · Frequently Bought Together · Cross-sell · Recently Viewed

Cart
    ↓ Cross-sell · Complete the set

Empty states
    ↓ Editorial collections · Wishlist

Future
    ↓ AI Recommendation · Personal Shopper
```

### Recommendation Slots

| Slot ID | Page | Position | Guest content | Logged-in content |
|---------|------|----------|---------------|-------------------|
| `home_trending` | Homepage | §6 Trending | Velocity sort 7d | Same |
| `home_for_you` | Homepage | After arrivals | Hidden | ML + fallback trending |
| `home_continue` | Homepage | Below hero (returning) | Hidden | Recent views + abandoned browse |
| `pdp_related` | PDP | Below FAQ | Same category/brand | + behaviour |
| `pdp_fbt` | PDP | Below related | Co-purchase pairs | Co-purchase pairs |
| `pdp_cross_sell` | PDP | Bottom rail | Complementary tags | Complementary tags |
| `pdp_recent` | PDP | Bottom | `localStorage` | Account merge |
| `cart_cross` | Cart | Below summary | Rule-based | Rule-based |
| `cart_empty` | Cart empty | Centre | Editor's picks | Wishlist |

### Recommendation Logic (Priority Order)

| Priority | Source | Use when |
|----------|--------|----------|
| 1 | **Editorial override** | Campaign meridian — hand-picked SKU list |
| 2 | **Co-purchase** | FBT — order history pairs |
| 3 | **Content similarity** | Same brand, category, age band |
| 4 | **Behavioural** | Views, wishlist, cart adds |
| 5 | **Collaborative** | Users like you (future) |
| 6 | **AI rank** | Semantic similarity (future) — `ai_recommendations` flag |
| 7 | **Fallback** | Trending / bestsellers — never empty |

### API Contract

| Endpoint | Params | Response |
|----------|--------|----------|
| `GET /v1/recommendations` | `slot`, `productId?`, `userId?`, `limit` | `{ items: ProductListItem[], source: 'editorial'|'ml'|'fallback' }` |

### Recommendation Rules

| Rule | Detail |
|------|--------|
| Max **12** items per rail | Prevent scroll fatigue |
| No duplicate of current PDP SKU | Filter self |
| OOS items deprioritized | Hide or badge |
| Sponsored slots labelled | Trust — "Featured" if paid |
| Explainability (AI phase) | "Because you viewed X" chip |

**Analytics:** `recommendation_impression`, `recommendation_click`, `recommendation_atc` with `slot_id`, `source`  
**Performance:** Lazy load below fold; skeleton rail  
**A/B:** `recommendations` experiment — editorial vs ML vs hybrid

*Homepage and PDP sections reference this architecture — do not duplicate slot definitions.*

---

# Search Journey Architecture

Search is among the **highest-intent** storefront paths. This section defines the full journey from keystroke to purchase.

```text
Typing
    ↓
Suggestions (autocomplete)
    ↓
Products · Brands · Categories (instant results)
    ↓
AI mode (optional — natural language)
    ↓
Search Results Page
    ↓
Filters · Sort
    ↓
PDP → Cart
```

### Journey Stages

| Stage | Trigger | UI | API | Target latency |
|-------|---------|-----|-----|----------------|
| **1. Focus** | Tap search icon / `/` shortcut | Overlay or inline expand | — | Instant |
| **2. Typing** | `input` events debounced 150ms | Loading shimmer in dropdown | — | — |
| **3. Suggestions** | ≥ 2 characters | Query chips + recent searches | `GET /v1/search/suggest?q=` | < 100ms perceived |
| **4. Instant results** | ≥ 2 characters | Top 4 products + 2 brands + 2 categories | `GET /v1/search?q=&limit=8` | < 200ms |
| **5. Submit** | Enter or search button | Navigate to `/search?q=` | Full search | < 300ms |
| **6. AI mode** | Toggle or NL detected | Explanation chips + results | `POST /v1/search/ai` | < 2s — flag `ai_search` |
| **7. Results PLP** | On search page | Full PLP pattern + facets | `GET /v1/search?q=&filters` | ISR/SSR |
| **8. Refine** | Filter/sort | Sheet sidebar | Same + facets | Optimistic counts |

### Search Result Types

| Type | Display in autocomplete | Display on results page |
|------|-------------------------|-------------------------|
| **Products** | Thumbnail, name, price | Full `ProductCard` grid |
| **Brands** | Logo + name | Brand header + grid |
| **Categories** | Name + count | Redirect or filtered PLP |
| **Collections** | Editorial image | Collection hero + grid |
| **Suggestions** | "Did you mean" | Spelling correction banner |

### Search Rules

| Rule | Detail |
|------|--------|
| Typo tolerance | Meilisearch fuzzy — [product/vision.md](./product/vision.md) |
| Zero results | Suggestions + popular searches + contact — never dead end |
| Safety | Age-restricted SKUs filtered by account/context |
| Guest recent | `localStorage` max 10 queries |
| Keyboard | Arrow navigate results; Enter selects — [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md) |

**Analytics:** `search_focus`, `search_suggest_impression`, `search_submit`, `search_result_click`, `search_filter`, `search_zero_results`  
**SEO:** Results page SSR; consider `noindex` for thin queries — [seo/strategy.md](./seo/strategy.md)

*Homepage [Search Experience](#search-experience-global) is a summary — this section is authoritative.*

---

# Future AI Architecture

AI capabilities are **architectural placeholders** — not implementation specs. Each assistant maps to journey stage and feature flag.

```text
Personal AI Shopper     → Discovery · Inspiration
Gift Assistant          → Confident · Excited
Birthday Finder         → Inspired → Confident
Age Recommendation      → Parent persona · Confident
Collector Recommendation→ Collector persona · Inspired
```

| Assistant | User need | Entry point | Output | Flag |
|-----------|-----------|-------------|--------|------|
| **Personal AI Shopper** | "Help me find something" | Homepage FAB / search | Curated product set + rationale | `ai_shopper` |
| **Gift Assistant** | "Gift for 7-year-old niece" | Gift Guide · search | Occasion + age filtered set | `ai_search` |
| **Birthday Finder** | "Birthday next week, ₹2000 budget" | Festival · gift landing | Shortlist + wrap option | `ai_search` |
| **Age Recommendation** | "Is this right for my child?" | PDP · age modules | Fit score + alternatives | `recommendations` |
| **Collector Recommendation** | "What matches my collection?" | Collector's Corner | Premium + limited SKUs | `recommendations` |

### AI Guardrails (All Assistants)

| Guardrail | Rule |
|-----------|------|
| **No hallucinated products** | Every SKU must exist in catalog API |
| **Safety first** | Age/choking filters server-enforced |
| **Human override** | Merchandising can pin/block recommendations |
| **Transparency** | "AI suggested" label — not disguised as editorial |
| **Fallback** | API fail → trending / editorial |
| **Privacy** | No PII in prompts logged; consent for personalization |

### AI Data Flow (Conceptual)

```text
User prompt
    ↓
Intent parser (age, occasion, budget, interest)
    ↓
Catalog filter (hard constraints)
    ↓
Ranker (Meilisearch + semantic / ML)
    ↓
Response UI (products + explanation chips)
    ↓
Analytics (ai_query, ai_result_click, ai_conversion)
```

**Ownership:** AI platform + merchandising approval workflow — [docs/ai/strategy.md](./ai/strategy.md)  
**Phase:** 4+ — flags remain OFF until guardrails verified in staging.

---

# Blueprint Field Dictionary

Every page blueprint below uses these fields. Definitions are canonical — do not reinterpret per page.

| Field | Definition |
|-------|------------|
| **Purpose** | Why this page exists in the system |
| **Business Goal** | Revenue, retention, or trust KPI |
| **SEO Goal** | Indexing, ranking, or noindex rationale |
| **Primary User Goal** | What the customer came to do |
| **Page Layout** | Shell + column structure — [14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md) · tokens: [Design Token References](#design-token-references) |
| **Section Order** | Top-to-bottom content sequence |
| **Component Mapping** | `@repo/ui` + `apps/web` — [11_COMPONENT_LIBRARY.md](./11_COMPONENT_LIBRARY.md) · [Appendix C](#appendix-c-component-inventory) |
| **Data Requirements** | Server/client data dependencies |
| **API Requirements** | REST `/v1` — [API Versioning Policy](#api-versioning-policy) · [Appendix B](#appendix-b-api-inventory) |
| **Loading State** | Initial paint behaviour |
| **Empty State** | Zero-data UX |
| **Error State** | Recoverable failure UX |
| **Skeleton State** | Placeholder matching final layout — [14_LAYOUT_SYSTEM.md §Layout Performance](./14_LAYOUT_SYSTEM.md#layout-performance) |
| **Responsive Behaviour** | [15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md) · breakpoints [03 §13](./03_DESIGN_TOKENS.md#13-breakpoints) |
| **Accessibility Notes** | [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md) · contrast [05 §9](./05_COLOR_SYSTEM.md#9-accessibility) |
| **Animation Notes** | [08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md) |
| **Performance Budget** | Page-level targets |
| **Core Web Vitals** | LCP, INP, CLS targets |
| **Structured Data** | JSON-LD — [seo/strategy.md](./seo/strategy.md) |
| **Analytics Events** | Funnel instrumentation |
| **Conversion Metrics** | Success measures |
| **Future Enhancements** | Phased roadmap |
| **Anti Patterns** | What not to build |
| **Engineering Notes** | Rendering, caching, implementation |

### Global Performance Baseline

| Metric | Target | Source |
|--------|--------|--------|
| LCP | < 2.5s mobile | [VISION.md §34](./VISION.md#34-performance-philosophy--budget) |
| INP | < 200ms | [product/vision.md](./product/vision.md) |
| CLS | < 0.1 | [14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md#layout-performance) |
| TTFB | < 600ms | [VISION.md §34](./VISION.md#34-performance-philosophy--budget) |
| Lighthouse mobile | 90+ perf, 95+ a11y | [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md) |

> **Implementation:** [Performance Architecture](#performance-architecture) · **Resilience:** [Error Recovery Architecture](#error-recovery-architecture)

### Global Shell (All Storefront Pages)

| Region | Component | Notes |
|--------|-----------|-------|
| Announcement | `AnnouncementBar` | Max one promo — [02_BRAND_GUIDELINES.md §29](./02_BRAND_GUIDELINES.md#29-homepage-philosophy) |
| Header | `Header` | Sticky; fixed height — no CLS |
| Main | `main#main` | Skip link target |
| Footer | `Footer` | 1→4 columns |

**Checkout exception:** Minimal header (logo only); no mega menu; no mascot — [07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md).

---

# Homepage

**Route:** `/`  
**Rendering:** ISR · revalidate 60s — [seo/strategy.md](./seo/strategy.md)

## Summary

| Field | Value |
|-------|-------|
| **Purpose** | Curated arrival experience — the station concourse |
| **Business Goal** | Drive qualified click-through to platforms and PDPs; establish premium positioning |
| **SEO Goal** | Rank for brand + "premium toys India"; `WebSite` + `SearchAction` schema |
| **Primary User Goal** | Orient to passion or age; reach relevant product in ≤ 2 taps (mobile) |

## Page Layout

Global shell → full-width sections in `container mx-auto px-4` → optional track divider between major sections (max 1 per viewport) — [14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md#homepage).

## Section Order (Canonical)

> **Authority:** [VISION.md §27](./VISION.md#27-homepage-philosophy) · [02_BRAND_GUIDELINES.md §29](./02_BRAND_GUIDELINES.md#29-homepage-philosophy)

| # | Section | Railway storytelling |
|---|---------|---------------------|
| 0 | Announcement Bar | Station bulletin |
| 1 | Hero — The Station | Arrival |
| 2 | Shop by Passion (Platform Grid) | Choose your platform |
| 3 | Shop by Age | Platform by developmental stage |
| 4 | New Arrivals (Arrival Board) | Fresh arrivals on the line |
| 5 | Featured Collections | Editorial platform stories |
| 6 | Trending | Momentum on the track |
| 7 | Premium Brands | Trusted manufacturers |
| 8 | Gift Guide | Occasion platforms |
| 9 | Best Sellers | Proven journeys |
| 10 | Why Khilona Junction (Trust) | Why travel with us |
| 11 | Reviews / Testimonials | Voices from the platform |
| 12 | Newsletter — Join the Journey | Stay on the line |
| 13 | Footer | Station map |

### Scroll Story (One Sentence)

The homepage scroll tells one story:

```text
Arrival → Discover → Choose → Trust → Buy → Stay Connected
```

| Scroll phase | Sections | Emotional beat |
|--------------|----------|----------------|
| **Arrival** | Announcement · Hero | Curious |
| **Discover** | Passion · Age · Arrivals · Collections · Trending | Inspired |
| **Choose** | Brands · Gift · Best Sellers | Confident in options |
| **Trust** | Why Khilona · Reviews | Confident in brand |
| **Buy** | (CTAs throughout — primary in hero + rails) | Excited |
| **Stay Connected** | Newsletter · Footer | Loyal |

**Designer note:** Each phase should feel complete before the next begins — use section rhythm `py-16 md:py-24` — [14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md#section-rhythm).

**Marketing note:** Campaign landing may deep-link to a scroll phase (e.g. Diwali → Gift phase) but full page order is preserved.

---

## Section Blueprints (Extreme Detail)

### Announcement Bar

| Aspect | Specification |
|--------|---------------|
| **Purpose** | Single timely message — sale, shipping, festival |
| **Layout** | Full width above header; single line |
| **Components** | `AnnouncementBar` |
| **Data** | CMS block: `message`, `link`, `dismissible`, `startAt`, `endAt` |
| **API** | `GET /v1/cms/announcements/active` |
| **Rules** | Max **one** active; dismiss persists in `localStorage` |
| **Responsive** | Truncate with ellipsis; tap expands or links |
| **A11y** | `role="region"` `aria-label="Announcement"`; dismiss button labelled |
| **Motion** | None or subtle fade on dismiss |
| **CWV** | Fixed height reserved — no header CLS |
| **Anti-pattern** | Multiple stacked banners; flashing text |

### Hero — The Station

| Aspect | Specification |
|--------|---------------|
| **Purpose** | Brand + primary CTA in 3 seconds |
| **Layout** | Full-bleed or contained 16:9 desktop / 4:5 mobile |
| **Components** | `HeroCarousel` or `HeroBanner`, `BrandLogo`, optional mascot — [07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md) |
| **Data** | CMS slides: `image`, `headline`, `subcopy`, `ctaLabel`, `ctaHref`, `priority` |
| **API** | `GET /v1/cms/homepage/hero` |
| **Rules** | Max **4 visual objects** per slide — [02_BRAND_GUIDELINES.md §29](./02_BRAND_GUIDELINES.md#29-homepage-philosophy); no autoplay video with sound |
| **Skeleton** | Hero aspect-ratio box + text placeholders |
| **Responsive** | Single slide mobile; 2–3 slide carousel desktop optional |
| **A11y** | Meaningful alt; pause control if auto-advance; one H1 per page |
| **Motion** | Crossfade `gentle`; respect `prefers-reduced-motion` |
| **CWV** | First slide `priority` + eager; LCP candidate |
| **Structured Data** | Hero image in `WebSite` context only |
| **Analytics** | `hero_impression`, `hero_cta_click` |
| **Anti-pattern** | Auto-play sound; 6+ carousel slides; countdown timers |

### Navigation

| Aspect | Specification |
|--------|---------------|
| **Purpose** | Persistent wayfinding — max 3 clicks to any product |
| **Components** | `Header`, `MegaMenu` (desktop), `Sheet` drawer (mobile), `SearchInput`, cart badge, account link |
| **Nav structure** | Shop · New Arrivals · Gift Guide · Collector's Corner · Account — [02_BRAND_GUIDELINES.md §26](./02_BRAND_GUIDELINES.md#26-information-architecture--navigation-philosophy) |
| **Mega menu columns** | Passion platforms · Age · Brands · Occasions · Collections |
| **Data** | `GET /v1/discovery` — dimensions tree |
| **Responsive** | `< lg` drawer; `≥ lg` horizontal + mega panel |
| **A11y** | `nav` landmark; Escape closes; arrow keys in menu |
| **Search** | See [Search Experience](#search-experience-global) below |
| **CWV** | Fixed header height |
| **Anti-pattern** | Hiding search on mobile; cart icon without count |

### Platform Grid — Shop by Passion

| Aspect | Specification |
|--------|---------------|
| **Purpose** | Interest-first discovery (cars, anime, STEM, etc.) |
| **Layout** | 1 → 2 → 3–4 col grid |
| **Components** | `PlatformGrid`, `CategoryCard` / `CollectionCard` |
| **Data** | Discovery `interest` dimensions with `slug`, `name`, `imageUrl`, `productCount` |
| **API** | `GET /v1/discovery/interest` |
| **Copy** | Section title: "Shop by Passion" — never "Categories" |
| **Railway** | Optional platform sign styling on cards |
| **Skeleton** | Grid of square aspect-ratio cards |
| **Analytics** | `platform_click` with `dimension_slug` |
| **Conversion** | Click-through rate to PLP |

### Shop by Age

| Aspect | Specification |
|--------|---------------|
| **Purpose** | Parent-first discovery by developmental stage |
| **Layout** | Horizontal rail mobile; grid desktop |
| **Components** | `AgeRail`, `CategoryCard` |
| **Data** | Discovery `age` bands: `0-12mo`, `1-3`, `3-5`, etc. |
| **API** | `GET /v1/discovery/age` |
| **Rules** | Second on homepage (after passion) — [VISION.md §27](./VISION.md#27-homepage-philosophy) |
| **A11y** | Age labels text — not emoji-only |

### New Arrivals (Arrival Board)

| Aspect | Specification |
|--------|---------------|
| **Purpose** | Freshness signal |
| **Components** | `ArrivalBoard`, `ProductCard`, `Carousel` |
| **Data** | Products `sort=newest`, `limit=12` |
| **API** | `GET /v1/products?sort=newest&limit=12` or collection `new-arrivals` |
| **Railway** | "Arrivals" naming — [02_BRAND_GUIDELINES.md §27](./02_BRAND_GUIDELINES.md#27-naming-conventions) |
| **Analytics** | `arrival_product_click` |

### Featured Collections

| Aspect | Specification |
|--------|---------------|
| **Purpose** | Editorial merchandising stories |
| **Components** | `FeaturedCollections`, `CollectionCard` |
| **Data** | Hand-picked collections with hero image + long description |
| **API** | `GET /v1/collections?featured=true` |
| **Layout** | 1–2 large editorial cards + supporting grid |

### Trending

| Aspect | Specification |
|--------|---------------|
| **Purpose** | Velocity-based social proof |
| **Components** | `ProductRails`, `ProductCard` |
| **Data** | `GET /v1/products?sort=popular&window=7d` |
| **Rules** | Label honestly — "Trending Now" not fake scarcity |

### Premium Brands

| Aspect | Specification |
|--------|---------------|
| **Purpose** | Manufacturer trust strip |
| **Layout** | Logo marquee or grid; lazy load off-screen |
| **Components** | `BrandStrip` |
| **API** | `GET /v1/brands?featured=true` |
| **SEO** | Links to `/brands/{slug}` |

### Gift Guide

| Aspect | Specification |
|--------|---------------|
| **Purpose** | High-intent occasion buyers |
| **Data** | Discovery `occasion` dimensions |
| **API** | `GET /v1/discovery/occasion` |
| **Links** | `/explore/occasion/{slug}` or `/occasions/{slug}` |

### Best Sellers

| Aspect | Specification |
|--------|---------------|
| **Purpose** | Social proof carousel |
| **Components** | `Carousel`, `ProductCard` |
| **API** | `GET /v1/products?sort=bestselling` |

### Trust — Why Khilona Junction

| Aspect | Specification |
|--------|---------------|
| **Purpose** | Trust architecture without being asked |
| **Components** | `WhyKhilona`, `TrustFeature` (3-col) |
| **Content** | Genuine products · Fast delivery · Easy returns · Safe payments |
| **Data** | CMS static blocks |
| **Layout** | Three column features — [14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md) |

### Testimonials / Reviews

| Aspect | Specification |
|--------|---------------|
| **Purpose** | Verified customer voices |
| **Components** | `ReviewCarousel`, `StarRating` |
| **Data** | Curated reviews `rating ≥ 4`, `verified=true` |
| **API** | `GET /v1/reviews/featured` |
| **Structured Data** | `Review` snippets optional on homepage — sparse use |

### Newsletter — Join the Journey

| Aspect | Specification |
|--------|---------------|
| **Purpose** | Relationship capture |
| **Components** | `NewsletterForm` |
| **API** | `POST /v1/marketing/subscribe` |
| **Copy** | "Join the Journey" — not "Subscribe!!!" |
| **A11y** | Label on email; success announced via `aria-live` |

### Footer

| Aspect | Specification |
|--------|---------------|
| **Purpose** | Wayfinding, legal, payments, logo |
| **Layout** | 1 → 2 → 4 columns — [14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md) |
| **Components** | `Footer` |
| **Content** | Shop · Help · Company · Legal; payment icons; social |

---

## Railway Storytelling (Homepage)

| Element | Max frequency | Reference |
|---------|---------------|-----------|
| Track divider between sections | 1 per viewport | [02_BRAND_GUIDELINES.md §21](./02_BRAND_GUIDELINES.md#21-railway-design-language) |
| Platform sign on cards | As designed | Collection headers |
| Mascot in hero | Optional 1 | [07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md) |
| Railway puns in copy | Forbidden in errors/legal | Brand guidelines |

---

## Search Experience (Global)

> **Authoritative spec:** [Search Journey Architecture](#search-journey-architecture)

| Mode | Behaviour |
|------|-----------|
| **Standard** | Autocomplete → suggestions → products/brands/categories → results PLP |
| **Recent** | `localStorage` recent queries |
| **Mobile** | Icon → full-screen search overlay |
| **Desktop** | Inline expand or command palette |
| **AI** | Natural language mode — flag `ai_search` |

**API:** `GET /v1/search/suggest`, `GET /v1/search?q=` — [discovery/api-contracts.md](./discovery/api-contracts.md)

**Analytics:** `search_focus`, `search_submit`, `search_result_click`, `search_no_results`

---

## AI Search (Phase 4+)

> **Authoritative spec:** [Search Journey Architecture §6](#search-journey-architecture) · [Future AI Architecture](#future-ai-architecture)

| Aspect | Specification |
|--------|---------------|
| **Flag** | `ai_search` — default OFF |
| **Purpose** | Natural language product discovery |
| **Guardrails** | Age/safety filters enforced server-side; no hallucinated products |
| **Analytics** | `ai_search_submit`, `ai_search_conversion` |

---

## Recommendation Areas

> **Authoritative spec:** [Recommendation Engine Architecture](#recommendation-engine-architecture)

| Area | Slot IDs |
|------|----------|
| Homepage | `home_trending`, `home_for_you`, `home_continue` |
| PDP | `pdp_related`, `pdp_fbt`, `pdp_cross_sell`, `pdp_recent` |
| Cart | `cart_cross`, `cart_empty` |

Personalization by persona — [Personalization Layer](#personalization-layer).  
Feature flag: `recommendations`.

---

## Homepage — Aggregate Specification

| Field | Value |
|-------|-------|
| **Loading State** | Shell + hero skeleton first; below-fold lazy |
| **Empty State** | N/A — CMS must always provide hero + one platform row |
| **Error State** | Degraded homepage: static hero + cached platforms; banner if API fail |
| **Skeleton State** | Per-section matching [14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md#skeleton-height-matching) |
| **Responsive Behaviour** | Mobile = canonical; see [15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md) |
| **Accessibility Notes** | One H1; skip link; carousel controls; reduced motion |
| **Animation Notes** | Section stagger optional `swift`; no parallax |
| **Performance Budget** | LCP = hero image < 2.5s; JS < 150KB initial |
| **Core Web Vitals** | LCP hero; CLS via fixed header + aspect ratios |
| **Structured Data** | `Organization`, `WebSite`, `SearchAction` |
| **Analytics Events** | `page_view`, section impressions, `platform_click`, `product_click`, `newsletter_signup` |
| **Conversion Metrics** | CTR to PLP/PDP; bounce rate; scroll depth to section 4 |
| **Future Enhancements** | Video hero; see [Experimentation Framework](#experimentation-framework) |
| **Anti Patterns** | Catalog dump; multiple promos; fake countdown; more than 13 sections |
| **Engineering Notes** | ISR 60s; parallel data fetch; RSC for static sections; client islands for carousel |

---

# Product Page (PDP)

**Route:** `/products/{slug}`  
**Rendering:** ISR · revalidate on product webhook — [seo/strategy.md](./seo/strategy.md)

## Summary

| Field | Value |
|-------|-------|
| **Purpose** | Mini flagship experience — convert consideration to purchase |
| **Business Goal** | Add-to-cart rate; minimize bounce |
| **SEO Goal** | Product rich results; unique title/description per SKU |
| **Primary User Goal** | Evaluate fit, safety, quality; purchase with confidence |

## Page Layout

| Viewport | Structure |
|----------|-----------|
| Mobile | Stack: gallery → buy box → tabs → recommendations |
| Desktop | 7+5 split: gallery left; sticky buy box right — [14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md#product-page-pdp) |

## Section Order

| # | Section |
|---|---------|
| 1 | Breadcrumb |
| 2 | Gallery |
| 3 | Buy box (title, price, variants, CTA, trust) |
| 4 | Sticky bar (mobile) |
| 5 | Age & safety |
| 6 | Description (prose) |
| 7 | Specifications |
| 8 | Offers / coupons (if applicable) |
| 9 | Shipping estimate |
| 10 | Reviews |
| 11 | FAQ |
| 12 | Frequently bought together |
| 13 | Related products |
| 14 | Recently viewed |
| 15 | Cross-sell rail |

---

## PDP Section Blueprints (Extreme Detail)

### Gallery

| Aspect | Specification |
|--------|---------------|
| **Components** | `ProductGallery`, `ImageFrame` |
| **Features** | Swipe mobile; zoom/pinch; thumbnail strip; video slot (future) |
| **Images** | AVIF/WebP `srcset`; 1:1 aspect; `_FRONT`, `_BACK`, `_DETAIL` — [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md) |
| **Data** | `product.images[]`, `variant.image` override |
| **CWV** | First image LCP; reserved `aspect-square`; blur placeholder |
| **A11y** | Descriptive alt per angle; gallery controls labelled |
| **Anti-pattern** | No dimensions; tiny thumbnails only |

### Sticky Buy Box

| Aspect | Specification |
|--------|---------------|
| **Desktop** | `position: sticky` in col 5 |
| **Mobile** | `ProductStickyBar` fixed bottom on scroll past buy box |
| **Components** | `ProductPricing`, `VariantSelector`, `AddToCartButton`, `WishlistButton` |
| **Rules** | One primary CTA; trust strip adjacent |
| **CWV** | Sticky bar pre-allocated height — safe-area inset |

### Variants

| Aspect | Specification |
|--------|---------------|
| **UI** | Swatches (colour) or pills (size); disabled when OOS |
| **Data** | `variants[]`: `sku`, `price`, `stock`, `attributes` |
| **API** | `GET /v1/products/{slug}` includes variants |
| **Behaviour** | URL update `?variant=` optional; gallery switches on variant |
| **A11y** | `radiogroup` + `aria-checked`; OOS announced |

### Inventory

| Aspect | Specification |
|--------|---------------|
| **In stock** | "Add to cart" enabled |
| **Low stock** | "Only {n} left" — **real inventory only** |
| **OOS** | "Notify me" → `POST /v1/stock-alerts` |
| **Anti-pattern** | Fake scarcity |

### Shipping

| Aspect | Specification |
|--------|---------------|
| **PIN code checker** | Input → `GET /v1/shipping/estimate?pin=` |
| **Display** | Delivery date range + fee |
| **Copy** | "Estimated arrival" — journey language optional |

### Offers & Coupons

| Aspect | Specification |
|--------|---------------|
| **PDP display** | Applicable promos as badges — "₹500 off with SAVE500" |
| **Application** | Coupon applied at cart/checkout — not PDP |
| **Components** | `Badge`, `PromoBanner` (inline) |

### Reviews

| Aspect | Specification |
|--------|---------------|
| **Components** | `ReviewList`, `StarRating`, `ReviewSummary` |
| **Data** | `aggregateRating`, `reviews[]` verified |
| **API** | `GET /v1/products/{id}/reviews` |
| **Features** | Star breakdown; AI summary (future); photo reviews |
| **Structured Data** | `aggregateRating` in Product schema |
| **A11y** | Ratings not colour-only |

### FAQ

| Aspect | Specification |
|--------|---------------|
| **Source** | AI-generated from attributes; human-approved |
| **Components** | `Accordion` |
| **Structured Data** | `FAQPage` JSON-LD |
| **SEO** | Long-tail query capture |

### Recommendations

> **Slot IDs:** `pdp_related`, `pdp_fbt`, `pdp_cross_sell`, `pdp_recent` — [Recommendation Engine Architecture](#recommendation-engine-architecture)

| Block | Logic |
|-------|-------|
| **Frequently bought together** | Bundle suggestion; multi-add |
| **Related products** | Same category/brand |
| **Cross-sell** | Complementary |
| **Recently viewed** | Client + API merge |

**API:** `GET /v1/recommendations?productId=`  
**Components:** `ProductCard` in `Carousel` or grid  
**Anti-pattern** | 50-product spam rail |

---

## PDP — SEO & Social

| Element | Specification |
|---------|---------------|
| **Title** | `{name} — Ages {age} \| Khilona Junction` ≤ 60 chars |
| **Meta description** | Template — [seo/strategy.md](./seo/strategy.md) |
| **H1** | Product name (one only) |
| **Canonical** | `/products/{slug}` |
| **OpenGraph** | `og:title`, `og:description`, `og:image` (1200×630), `og:type=product` |
| **Twitter Card** | `summary_large_image` |
| **Structured Data** | `Product`, `BreadcrumbList`, `FAQPage`, `Offer` |

---

## PDP — Performance & Images

| Technique | Rule |
|-----------|------|
| TTFB | < 200ms cached ISR |
| LCP | Hero product image < 2.5s |
| Images | `priority` on first; lazy on thumbs |
| Formats | AVIF → WebP → JPEG |
| Zoom | Full-res load on interaction |

---

## PDP — Aggregate Specification

| Field | Value |
|-------|-------|
| **Loading State** | Gallery skeleton + buy box skeleton |
| **Empty State** | N/A — unpublished products 404 |
| **Error State** | 404 product not found; 500 retry |
| **Skeleton State** | 7+5 layout skeleton matching final |
| **Responsive Behaviour** | Stack mobile; sticky bar; [15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md) |
| **Accessibility Notes** | Focus on variant change; sticky bar keyboard accessible |
| **Animation Notes** | `productCardHover` on rails; gallery swipe native |
| **Performance Budget** | LCP < 2.5s; PDP TTFB < 200ms cached |
| **Core Web Vitals** | CLS via aspect-ratio gallery |
| **Analytics Events** | `view_item`, `add_to_cart`, `add_to_wishlist`, `variant_select`, `pin_check` |
| **Conversion Metrics** | ATC rate; review engagement; recommendation CTR |
| **Future Enhancements** | 360° view; AR preview; compare checkbox |
| **Anti Patterns** | Manufacturer dump description; pop-up coupons; autoplay video |
| **Engineering Notes** | ISR + webhook revalidate; server components for SEO body |

---

# Checkout

**Routes:** `/cart` → `/checkout` → `/checkout/success`  
**Rendering:** SSR · **noindex** — [seo/strategy.md](./seo/strategy.md)

## Summary

| Field | Value |
|-------|-------|
| **Purpose** | Complete purchase with minimal friction |
| **Business Goal** | Checkout conversion; minimize abandonment |
| **SEO Goal** | `noindex` — transactional |
| **Primary User Goal** | Pay and receive confirmation |

## Flow Architecture

```text
Cart
    ↓
Checkout entry (guest | login)
    ↓
Address
    ↓
Shipping method
    ↓
Payment
    ↓
Review
    ↓
Confirmation (success | failure)
    ↓
Recovery (abandoned cart — future)
```

> **State machines:** [State Machine Diagrams §Checkout & Cart](#state-machine-diagrams) — authoritative transitions for frontend and QA.

---

## Cart (`/cart`)

| Field | Value |
|-------|-------|
| **Page Layout** | Single column lines + summary card; recommendations below |
| **Section Order** | Line items → coupon → summary → trust strip → recommendations |
| **Components** | `CartLineItem`, `QuantityStepper`, `CartSummary`, `CouponInput`, `CartTrustStrip`, `ProductCard` |
| **Data** | Session cart + product snapshots |
| **API** | `GET/PATCH/DELETE /v1/cart`, `POST /v1/cart/items` |
| **Loading** | Optimistic qty updates |
| **Empty State** | "Your platform is clear" + curated collections — [VISION.md](./VISION.md) |
| **Error State** | Rollback qty; toast with retry |
| **Skeleton** | Line item rows matching height |
| **Responsive** | Summary sticky bottom mobile |
| **A11y** | Stepper labels; remove button named |
| **Animation** | `gentle` on qty change |
| **Performance** | INP < 200ms on stepper |
| **Analytics** | `view_cart`, `remove_from_cart`, `apply_coupon` |
| **Conversion** | Cart → checkout rate |
| **Anti Patterns** | Hidden fees; surprise shipping at checkout |
| **Engineering** | Guest session cookie; merge on login |

> **State machine:** [Cart State Machine](#cart-state-machine)

---

## Checkout Entry

| Path | Behaviour |
|------|-----------|
| **Guest checkout** | Default — email + phone capture at address step |
| **Login checkout** | Optional; prefill addresses |
| **Components** | `CheckoutAuthChoice` |
| **Rule** | Never force account creation before payment |

---

## Address Step

| Aspect | Specification |
|--------|---------------|
| **Fields** | Name, phone, PIN, address lines, city, state |
| **Logged-in** | Saved addresses radio + add new |
| **API** | `GET /v1/account/addresses`, `POST /v1/checkout/address` |
| **Validation** | PIN format; phone 10-digit |
| **A11y** | All labels; errors `aria-describedby` — [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md) |

---

## Shipping Step

| Aspect | Specification |
|--------|---------------|
| **Data** | Methods from Shiprocket by PIN |
| **API** | `GET /v1/shipping/methods?pin=` |
| **Display** | Price + estimated delivery window |
| **Copy** | "Departure estimate" optional — brand voice |

---

## Payment Step

| Aspect | Specification |
|--------|---------------|
| **Provider** | Cashfree — UPI, cards, netbanking, wallets |
| **UPI-first** | Prominent UPI intent for India |
| **API** | `POST /v1/checkout/payment-session` |
| **Security** | PCI via provider iframe/SDK; no card storage |
| **A11y** | Payment method radio group labelled |

---

## Review Step

| Aspect | Specification |
|--------|---------------|
| **Content** | Items, address, shipping, total breakdown (GST visible) |
| **Layout** | Desktop: summary sidebar sticky; mobile: collapsible |
| **CTA** | "Place order" / "Pay ₹{total}" |
| **API** | `POST /v1/orders` |

---

## Confirmation — Success

| Aspect | Specification |
|--------|---------------|
| **Route** | `/checkout/success?order={id}` |
| **Components** | `OrderConfirmation`, `JourneyTracker` preview |
| **Data** | Order id, items, total, estimated delivery |
| **Copy** | "Your order is on its journey" |
| **CTA** | Track journey · Continue shopping |
| **Analytics** | `purchase` (e-commerce) |
| **Motion** | Track-draw progress `gentle` — [08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md) |
| **Email** | Order confirmation triggered |

---

## Confirmation — Failure

| Aspect | Specification |
|--------|---------------|
| **States** | Payment declined · timeout · inventory conflict |
| **UX** | Clear reason + retry payment + contact support |
| **Recovery** | Preserve cart; no double charge |
| **Analytics** | `checkout_error` with reason code |
| **A11y** | Error announced; focus first action |

---

## Checkout — Aggregate Specification

| Field | Value |
|-------|-------|
| **Page Layout** | Single column; minimal header (logo only) |
| **Components** | `CheckoutForm`, `CheckoutSteps`, `OrderSummary` |
| **Loading State** | Step skeleton; payment processing spinner |
| **Empty State** | Redirect to cart if empty |
| **Error State** | Inline field errors; payment failure page |
| **Skeleton State** | Form fields matching final layout |
| **Responsive Behaviour** | Mobile full-width; summary accordion |
| **Accessibility Notes** | P0 keyboard path; no mascot — [07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md) |
| **Animation Notes** | Step transition `swift`; no distraction |
| **Performance Budget** | Step transition < 200ms; payment < 2s after confirm |
| **Core Web Vitals** | CLS stable form; no layout jump on validation |
| **Structured Data** | None (noindex) |
| **Analytics Events** | `begin_checkout`, `add_shipping_info`, `add_payment_info`, `purchase` |
| **Conversion Metrics** | Checkout funnel drop-off per step |
| **Future Enhancements** | One-click returning user; gift wrap; COD |
| **Anti Patterns** | Forced registration; surprise costs; multi-page reload |
| **Engineering Notes** | SSR; no full page reload between steps; idempotent order create |

---

# State Machine Diagrams

Formal state machines for frontend state management and QA test paths. **Terminal states** are double-circled in prose as `[terminal]`.

---

## Cart State Machine

```text
                    ┌─────────────┐
                    │    EMPTY    │
                    └──────┬──────┘
                           │ add item
                           ▼
                    ┌─────────────┐
              ┌────│   ACTIVE    │────┐
              │    └──────┬──────┘    │
    remove all│           │           │ save for later
              ▼           │ update qty│
         [EMPTY]          │ apply coup│
                          ▼           ▼
                   ┌─────────────┐  ┌─────────────┐
                   │   ACTIVE    │  │ SAVED_LATER │
                   │ (modified)  │  └──────┬──────┘
                   └──────┬──────┘         │ restore
                          │                │
                          │ begin checkout │
                          ▼                │
                   ┌─────────────┐         │
                   │  CHECKOUT   │◄────────┘
                   │  (locked)   │
                   └──────┬──────┘
                          │ abandon / fail
                          ▼
                   ┌─────────────┐
                   │   ACTIVE    │
                   └─────────────┘
```

| Transition | Trigger | Side effect |
|------------|---------|-------------|
| EMPTY → ACTIVE | First `POST /v1/cart/items` | Create session cart |
| ACTIVE → ACTIVE | Qty change, coupon | Optimistic UI + API sync |
| ACTIVE → SAVED_LATER | Save for later | Line moves to saved list |
| ACTIVE → CHECKOUT | "Proceed to checkout" | Validate stock server-side |
| CHECKOUT → ACTIVE | Back / payment fail | Unlock cart |
| * → EMPTY | Remove last item | Show empty state collections |

---

## Checkout State Machine

```text
┌──────┐
│ CART │ (prerequisite: non-empty)
└──┬───┘
   │ enter checkout
   ▼
┌──────────┐     guest path      ┌─────────┐
│  ENTRY   │────────────────────►│ ADDRESS │
│ guest /  │     login path      └────┬────┘
│ login    │──────────────────────────┤
└──────────┘                          │
                                      ▼
                               ┌─────────────┐
                               │  SHIPPING   │
                               └──────┬──────┘
                                      │
                                      ▼
                               ┌─────────────┐
                               │  PAYMENT    │
                               └──────┬──────┘
                                      │
                                      ▼
                               ┌─────────────┐
                               │   REVIEW    │
                               └──────┬──────┘
                                      │ place order
                    ┌─────────────────┼─────────────────┐
                    ▼                 ▼                 ▼
             ┌────────────┐    ┌────────────┐    ┌────────────┐
             │ PROCESSING │    │  SUCCESS   │    │  FAILURE   │
             └─────┬──────┘    │ [terminal] │    └─────┬──────┘
                   │           └────────────┘          │
                   │ success                           │ retry
                   └──────────────────────────────────►│
                                                       ▼
                                                ┌────────────┐
                                                │   RETRY    │──► PAYMENT
                                                └────────────┘
                                                       │
                                                       └──► CART (inventory conflict)
```

| State | Valid actions | Invalid (block) |
|-------|---------------|-----------------|
| ENTRY | Continue guest, login | Skip to payment |
| ADDRESS | Next, save address | Next with invalid PIN |
| SHIPPING | Select method | None selected |
| PAYMENT | Select method, pay | Pay with stale total |
| REVIEW | Confirm, edit step back | Double submit |
| PROCESSING | — (disabled UI) | All navigation |
| SUCCESS | Track, shop | — |
| FAILURE | Retry, contact, return cart | — |

**QA paths:** Guest happy path · Logged-in saved address · Payment decline → retry · Inventory conflict → cart · Session expire at REVIEW → re-auth.

---

## Login & Auth State Machine

```text
┌─────────┐
│ ANON    │◄────────────────────────────┐
└────┬────┘                             │
     │ open login                       │ logout
     ▼                                  │
┌─────────┐    invalid creds    ┌───────┴───┐
│ LOGIN   │────────────────────►│ LOGIN_ERR │
│ FORM    │◄────────────────────│ (retry)   │
└────┬────┘    retry             └───────────┘
     │ success
     ▼
┌─────────┐    refresh ok   ┌─────────────┐
│AUTHENTIC│◄───────────────│  SESSION    │
│  ATED   │                │  REFRESH    │
└────┬────┘    refresh fail └──────┬──────┘
     │                              │
     │ token expiry                 ▼
     │                       ┌─────────────┐
     └──────────────────────►│ SESSION     │
                               │ EXPIRED     │
                               └──────┬──────┘
                                      │ re-login
                                      ▼
                               ┌─────────────┐
                               │ LOGIN FORM  │
                               └─────────────┘

Parallel: FORGOT_PASSWORD → EMAIL_SENT → RESET_FORM → AUTHENTICATED
Parallel: REGISTER_FORM → VERIFY (future) → AUTHENTICATED
```

| State | UX |
|-------|-----|
| ANON | Full guest commerce |
| LOGIN_ERR | Inline error; no lockout message revealing account existence |
| SESSION_EXPIRED | Modal; preserve `returnUrl` + cart |
| AUTHENTICATED | Merge guest cart via `POST /v1/cart/merge` |

---

## Order Lifecycle State Machine

Customer-visible **Journey** states — maps to `JourneyTracker` / `JourneyTimeline`.

```text
┌─────────┐
│ PLACED  │
└────┬────┘
     ▼
┌───────────┐
│ CONFIRMED │
└─────┬─────┘
      ▼
┌─────────┐
│ PACKED  │
└────┬────┘
     ▼
┌──────────┐
│ SHIPPED  │ (Departures — AWB assigned)
└────┬─────┘
     ▼
┌───────────┐
│ DELIVERED │ [terminal success]
└───────────┘

     ┌───────────┐
     │ CANCELLED │ [terminal] ← from PLACED/CONFIRMED (policy window)
     └───────────┘

     ┌───────────┐
     │  RETURN   │ ← from DELIVERED (eligibility window)
     │ REQUESTED │
     └─────┬─────┘
           ▼
     ┌───────────┐
     │ REFUNDED  │ [terminal]
     └───────────┘
```

| State | Customer copy | Notifications |
|-------|---------------|---------------|
| PLACED | "Order received" | Email confirmation |
| CONFIRMED | "Preparing your order" | SMS optional |
| PACKED | "Ready to depart" | — |
| SHIPPED | "On its journey" + track link | SMS + email |
| DELIVERED | "Arrived" | Review request (delayed) |
| CANCELLED | "Order cancelled" | Refund timeline |
| RETURN | "Return in progress" | Pickup schedule |

**Webhook source:** Shiprocket → `POST /v1/webhooks/shiprocket` — [Error Recovery](#error-recovery-architecture) on webhook delay.

---

# PLP Pattern (Shared)

Applies to: **Collection**, **Category**, **Brand**, **Search**, **Offers**, **New Arrivals**, **Best Sellers**, **Festival Landing**, **Explore dimensions**.

## PLP Template

| Field | Value |
|-------|-------|
| **Purpose** | Browse and filter products to find right item |
| **Business Goal** | PLP → PDP click-through |
| **SEO Goal** | Index base URL; `noindex` heavy filter combinations |
| **Primary User Goal** | Narrow selection; compare cards |
| **Page Layout** | Title + breadcrumb → toolbar → grid → pagination |
| **Section Order** | Breadcrumb · Hero (optional editorial) · Description · Filters · Sort · Grid · Pagination |
| **Components** | `Breadcrumb`, `PLPHeader`, `FilterSheet`/`FilterSidebar`, `SortSelect`, `ProductGrid`, `ProductCard`, `Pagination` |
| **Data** | Products + facets + meta |
| **API** | `GET /v1/products` with filters; Meilisearch for search |
| **Loading State** | Skeleton grid matching 2/4 col |
| **Empty State** | Suggestions + clear filters — not "No results" |
| **Error State** | Retry + popular products |
| **Skeleton State** | Card aspect-ratio skeletons |
| **Responsive** | 2→4 col; filter sheet mobile — [15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md) |
| **A11y** | Filter sheet focus trap; sort labelled |
| **Animation** | Optional stagger `swift` |
| **Performance** | Virtualize 100+ items; lazy images |
| **CWV** | CLS via card aspect ratio |
| **Structured Data** | `ItemList`, `BreadcrumbList` |
| **Analytics** | `view_item_list`, `filter_apply`, `sort_change`, `product_click` |
| **Conversion** | PLP CTR; filter usage |
| **Anti Patterns** | Infinite scroll without position restore; filter-only URLs indexed |
| **Engineering** | ISR 300s PLP; SSR for search |

---

# Page Blueprints

## Collection Page

**Route:** `/collections/{slug}`

| Field | Value |
|-------|-------|
| **Purpose** | Editorial merchandising above taxonomy |
| **Business Goal** | Campaign conversion; storytelling |
| **SEO Goal** | `Collection` meta; `ItemList` schema |
| **Primary User Goal** | Explore themed assortment |
| **Differentiators** | Hero image; long-form copy; hand-picked sort order |
| **API** | `GET /v1/collections/{slug}` |
| **Future** | Scheduled publish; A/B collection hero |

---

## Category Page

**Route:** `/categories/{slug}` · `/categories/{parent}/{child}`

| Field | Value |
|-------|-------|
| **Purpose** | Taxonomic product browse |
| **Business Goal** | Capture category SEO traffic |
| **SEO Goal** | Unique H1 + 100+ words top categories — [seo/strategy.md](./seo/strategy.md) |
| **Primary User Goal** | Find products in category |
| **Differentiators** | Faceted filters; subcategory chips |
| **API** | `GET /v1/categories/{slug}` |

---

## Brand Page

**Route:** `/brands/{slug}` · `/brands` (index)

| Field | Value |
|-------|-------|
| **Purpose** | Manufacturer authority and range |
| **Business Goal** | Brand loyalty; higher AOV |
| **SEO Goal** | `{brand} toys India` queries |
| **Primary User Goal** | Shop specific manufacturer |
| **Section Order** | Brand hero · logo · description · grid |
| **API** | `GET /v1/brands/{slug}` |
| **Structured Data** | `Brand` + `ItemList` |

---

## Search Page

**Route:** `/search?q={query}`

> **Authoritative spec:** [Search Journey Architecture](#search-journey-architecture)

| Field | Value |
|-------|-------|
| **Purpose** | Intent-specific product discovery |
| **Business Goal** | Capture search-led conversion |
| **SEO Goal** | SSR; `noindex` for thin arbitrary queries |
| **Primary User Goal** | Find product by keyword |
| **Differentiators** | Full journey: suggest → instant → filters → PLP |
| **API** | `GET /v1/search?q=` with facets |
| **Empty State** | Spelling suggestions; popular searches; AI mode offer |
| **Feature flag** | `ai_search` for NL mode on results |

---

## Wishlist

**Route:** `/account/wishlist` · heart on cards/PDP

| Field | Value |
|-------|-------|
| **Purpose** | Save for later; gift planning |
| **Business Goal** | Return visits; conversion |
| **SEO Goal** | `noindex` |
| **Primary User Goal** | Manage saved products |
| **Page Layout** | Same grid as PLP |
| **Components** | `WishlistGrid`, `WishlistCard`, `ProductCard` |
| **API** | `GET/POST/DELETE /v1/wishlist` |
| **Empty State** | Illustrated empty + CTA — [09_ILLUSTRATION_SYSTEM.md](./09_ILLUSTRATION_SYSTEM.md) |
| **Guest** | Prompt login to persist; local fallback optional |
| **Analytics** | `add_to_wishlist`, `wishlist_to_cart` |
| **Future** | Share wishlist link |

---

## Order Success

**Route:** `/checkout/success`

*See [Checkout — Confirmation Success](#confirmation--success).*

---

## Order History

**Route:** `/account/orders` · `/account/orders/{id}`

| Field | Value |
|-------|-------|
| **Purpose** | Post-purchase visibility |
| **Business Goal** | Reduce support tickets |
| **SEO Goal** | `noindex` |
| **Primary User Goal** | Track and review orders |
| **Section Order** | Filters · order cards · pagination |
| **Detail Page** | `JourneyTracker`, line items, invoice, cancel/return |
| **Components** | `OrderCard`, `JourneyTimeline`, `ShipmentTimeline` |
| **API** | `GET /v1/account/orders`, `GET /v1/account/orders/{id}` |
| **Copy** | "Journey" not "Shipment status" |
| **Analytics** | `journey_view` |

> **State machine:** [Order Lifecycle State Machine](#order-lifecycle-state-machine)

---

## Profile

**Route:** `/account/profile`

| Field | Value |
|-------|-------|
| **Purpose** | Identity management |
| **Business Goal** | Data accuracy for delivery |
| **Components** | `ProfileForm` |
| **API** | `GET/PATCH /v1/account/profile` |
| **A11y** | Password change flow labelled |

---

## Addresses

**Route:** `/account/addresses`

| Field | Value |
|-------|-------|
| **Purpose** | Delivery address CRUD |
| **Components** | `AddressCard`, `AddressForm` |
| **API** | `GET/POST/PATCH/DELETE /v1/account/addresses` |
| **Rules** | One default; validate PIN |

---

## Login · Register · Forgot Password

| Page | Route | Purpose |
|------|-------|---------|
| **Login** | `/login` | Returning user auth |
| **Register** | `/register` | Account creation |
| **Forgot Password** | `/forgot-password` | Password reset flow |

| Field | Shared value |
|-------|--------------|
| **Page Layout** | Centred card `max-w-md`; minimal header |
| **Components** | `AuthForm`, `FormInput`, `Button` |
| **API** | `POST /v1/auth/login`, `register`, `forgot-password`, `reset-password` |
| **SEO Goal** | `noindex` |
| **A11y** | P0 form labels — [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md) |
| **Analytics** | `login`, `sign_up` |
| **Anti Patterns** | Forced login before browse; CAPTCHA without accessible alternative |

> **State machine:** [Login & Auth State Machine](#login--auth-state-machine)

---

## About

**Route:** `/about`

| Field | Value |
|-------|-------|
| **Purpose** | Brand story and trust |
| **Business Goal** | Brand consideration |
| **SEO Goal** | Brand queries; `Organization` schema |
| **Layout** | Prose `max-w-prose` + imagery |
| **Rendering** | SSG |

---

## Contact

**Route:** `/contact`

| Field | Value |
|-------|-------|
| **Purpose** | Support entry point |
| **Components** | `ContactForm` |
| **API** | `POST /v1/support/tickets` |
| **A11y** | Form validation announced |

---

## FAQ

**Route:** `/faq`

| Field | Value |
|-------|-------|
| **Purpose** | Self-serve support |
| **SEO Goal** | `FAQPage` schema |
| **Components** | `Accordion` |
| **Content** | CMS-driven Q&A |

---

## Blogs

**Route:** `/blog` · `/blog/{slug}`

| Field | Value |
|-------|-------|
| **Purpose** | Content marketing; buying guides |
| **SEO Goal** | `Article` schema; internal links to PLP/PDP |
| **Layout** | List: cards; Detail: prose + related products |
| **Rendering** | SSG/ISR |
| **Phase** | Phase 3 — [apps/web/docs/routing.md](../apps/web/docs/routing.md) |

---

## Gift Cards

**Route:** `/gift-cards` *(future)*

| Field | Value |
|-------|-------|
| **Purpose** | Gift card purchase and balance |
| **Business Goal** | Incremental revenue; gifting |
| **Phase** | Future — [product/vision.md](./product/vision.md) |
| **Components** | `GiftCardForm`, balance lookup |

---

## Offers

**Route:** `/offers` · `/products?promo={id}`

| Field | Value |
|-------|-------|
| **Purpose** | Promotional landing |
| **Business Goal** | Campaign conversion |
| **SEO Goal** | Index main offers page; time-bound promos canonical |
| **Layout** | PLP pattern with promo hero |
| **API** | `GET /v1/promotions/{slug}/products` |

---

## New Arrivals

**Route:** `/collections/new-arrivals` or `/explore/trending/new`

| Field | Value |
|-------|-------|
| **Purpose** | Freshness discovery |
| **SEO Goal** | "New toys" queries |
| **Layout** | PLP sorted by `newest` |
| **Copy** | "New Arrivals" — [02_BRAND_GUIDELINES.md §27](./02_BRAND_GUIDELINES.md#27-naming-conventions) |

---

## Best Sellers

**Route:** `/collections/best-sellers`

| Field | Value |
|-------|-------|
| **Purpose** | Social proof browse |
| **Layout** | PLP sorted by `bestselling` |

---

## Festival Landing Pages

**Route:** `/occasions/{slug}` · `/festivals/{slug}` · `/explore/occasion/{slug}`

| Field | Value |
|-------|-------|
| **Purpose** | Seasonal high-intent gifting (Diwali, Christmas, Rakhi) |
| **Business Goal** | Seasonal revenue spikes |
| **SEO Goal** | Programmatic occasion hubs — [seo/strategy.md](./seo/strategy.md) |
| **Layout** | Editorial hero + gift guides + curated PLP |
| **Data** | Discovery `occasion` dimension + CMS hero |
| **API** | `GET /v1/discovery/occasion/{slug}` |
| **Railway** | Subtle — occasion name primary |
| **Analytics** | `festival_landing_view`, `gift_guide_click` |
| **Future** | Countdown to festival (accessible, no flash) |

---

# Account Shell

**Route group:** `/account/*`  
**Layout:** Sidebar + main (3+9 at `lg`) — [14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md#account--search--admin--seller)

| Nav item | Route |
|----------|-------|
| Overview | `/account` |
| Orders | `/account/orders` |
| Wishlist | `/account/wishlist` |
| Addresses | `/account/addresses` |
| Profile | `/account/profile` |

**Auth guard:** Redirect to `/login?returnUrl=` if unauthenticated.

---

# Error Recovery Architecture

Page blueprints define **local** error states. This section defines **global resilience** — one reference for engineers.

```text
Authentication Failure
    ↓ Retry · re-login · return URL preserved

API Failure
    ↓ Fallback cache · degraded UI

Timeout
    ↓ Retry banner · exponential backoff

Circuit Breaker
    ↓ Stop hammering · serve stale · alert ops

Maintenance Mode
    ↓ Static station page · ETA · status link
```

### Recovery Matrix

| Failure type | User experience | System response | Fallback |
|--------------|-----------------|-----------------|----------|
| **Auth failure** (401) | "Session expired" modal | Clear invalid token; preserve `returnUrl` | Guest browse continues |
| **Auth failure** (403) | "You don't have access" | No retry loop | Redirect home |
| **API failure** (5xx) | Retry banner + stale content | 3 retries exponential backoff | ISR/CDN cache — [Offline Behaviour](#offline-behaviour) |
| **API failure** (4xx validation) | Inline field errors | No retry; show server message | — |
| **Timeout** (> 8s client) | "Taking longer than usual" | Cancel in-flight; offer retry | Cached shell |
| **Network offline** | Offline banner | Queue mutations — wishlist, cart sync later | [Offline Behaviour](#offline-behaviour) |
| **Circuit open** | "We're busy — showing saved version" | API gateway stops upstream calls N seconds | Stale ISR + Redis |
| **Maintenance** | Branded maintenance page | `503` + `Retry-After` header | Static HTML at edge |

### Authentication Failure Flow

| Step | Behaviour |
|------|-----------|
| 1 | Detect 401 on protected route or API call |
| 2 | Attempt silent refresh via httpOnly refresh cookie |
| 3 | Refresh success → retry original request |
| 4 | Refresh fail → modal "Sign in again" with `returnUrl` |
| 5 | Never clear cart on auth fail |

*Security:* [Security References](#security-references) · *API:* [apps/api/docs/security.md](../apps/api/docs/security.md)

### Circuit Breaker (API Client)

| Parameter | Value |
|-----------|-------|
| Failure threshold | 5 failures in 30s per endpoint group |
| Open duration | 60s |
| Half-open | 1 probe request |
| Groups | `catalog`, `search`, `cart`, `checkout`, `auth` |

**Rule:** Checkout and payment groups **never** serve stale prices — fail closed with clear message.

### Maintenance Mode

| Trigger | Manual ops flag or health check aggregate |
| Display | Logo + "Station under brief maintenance" + ETA |
| Bypass | Staff IP / header for smoke tests |
| SEO | `503` temporary — not indexed |

**Analytics:** `error_recovery_shown`, `retry_clicked`, `circuit_open`, `maintenance_view`

---

# Performance Architecture

CWV targets live in [Blueprint Field Dictionary](#blueprint-field-dictionary) and [14_LAYOUT_SYSTEM.md §Layout Performance](./14_LAYOUT_SYSTEM.md#layout-performance). This chapter centralizes **how** the storefront achieves them.

> **Also see:** [VISION.md §34](./VISION.md#34-performance-philosophy--budget) · [seo/strategy.md](./seo/strategy.md) rendering table · [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md)

### Rendering Model

| Layer | Technology | Use |
|-------|------------|-----|
| **Default** | React Server Components (RSC) | Catalog, SEO body, static sections |
| **Client islands** | `"use client"` | Cart, filters, gallery swipe, checkout form |
| **Streaming** | React `Suspense` | Below-fold sections; progressive HTML |
| **Suspense boundaries** | Per section | Homepage rails, PDP recommendations |

### RSC Boundaries

| Page | Server (RSC) | Client |
|------|--------------|--------|
| Homepage | Hero CMS, platform grid, trust copy | Carousel controls, newsletter |
| PLP | Product grid initial, meta, breadcrumbs | Filters, sort, pagination |
| PDP | Description, specs, SEO, JSON-LD | Gallery, variants, sticky bar |
| Cart | Line items SSR optional | Qty stepper, coupon |
| Checkout | — | Full client — form state |
| Account | Order list shell | Interactive filters |

**Rule:** Push `"use client"` to the **smallest leaf** that needs interactivity.

### Streaming & Suspense

| Pattern | Implementation |
|---------|----------------|
| Shell first | Header + hero skeleton stream immediately |
| Section boundaries | Each homepage rail in own `Suspense` |
| `loading.tsx` | Route-level fallback matching layout — [14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md) |
| Error boundaries | `error.tsx` per route group with retry |

### Prefetch Strategy

| Link type | Prefetch |
|-----------|----------|
| Above-fold nav | `prefetch` on hover (desktop) |
| Product cards in viewport | `prefetch={true}` Next.js Link |
| PDP from PLP | Prefetch on `IntersectionObserver` |
| Checkout | **No** prefetch — avoid stale cart |
| Account | Prefetch on hover only when authenticated |

### Edge Caching & Route Segment Caching

| Route | Strategy | TTL / revalidate |
|-------|----------|------------------|
| `/` | ISR | 60s — [seo/strategy.md](./seo/strategy.md) |
| `/products/[slug]` | ISR | On product webhook |
| `/categories/*`, `/collections/*`, `/brands/*` | ISR | 300s |
| `/search` | SSR dynamic | No CDN cache on results |
| `/cart`, `/checkout`, `/account/*` | Dynamic | `cache: no-store` |
| Static policies | SSG | Build time |

**Edge:** Vercel edge cache for ISR HTML; Cloudflare CDN for media — [architecture/technical-architecture.md](./architecture/technical-architecture.md)

### Cache Invalidation

| Event | Invalidation |
|-------|--------------|
| Product publish/update | PDP path + PLP tags + sitemap job |
| Collection change | Collection path + homepage if featured |
| CMS hero change | Homepage `/` |
| Price change | PDP + affected PLPs — **never** stale checkout |
| Manual | Admin "purge cache" → BullMQ → revalidate API |

### Image Loading Strategy

| Context | Strategy |
|---------|----------|
| Hero / PDP first image | `priority`, eager, AVIF/WebP |
| Product grid | Lazy, `sizes` per breakpoint — [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md) |
| Below fold | `loading="lazy"` |
| Placeholder | Blur/LQIP in reserved aspect box |
| CDN | Cloudflare R2 + edge |

**Rule:** Every image has dimensions or aspect-ratio wrapper — CLS prevention.

### Performance Monitoring

| Signal | Tool |
|--------|------|
| RUM CWV | Vercel Analytics / web-vitals |
| Lighthouse CI | PR gate — [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md) |
| API latency | APM on `/v1` p95 |

---

# Security References

Storefront security is **shared** with API — this section maps customer-facing boundaries. Full API controls: [apps/api/docs/security.md](../apps/api/docs/security.md) · [VISION.md §36](./VISION.md).

| Control | Storefront role | Implementation |
|---------|-----------------|----------------|
| **CSRF** | Browser mutations | SameSite cookies; CSRF token on cookie-auth POST (planned Phase 7) |
| **Rate limiting** | Abuse prevention | API `@nestjs/throttler` — tighter on `/auth`, `/search`, `/checkout` |
| **Bot protection** | Scrape/checkout abuse | Cloudflare WAF; challenge on anomaly |
| **Session expiry** | Stolen session limit | Access JWT short TTL; refresh rotation |
| **Secure cookies** | Token storage | `httpOnly`, `Secure`, `SameSite=Lax` |
| **Payment boundaries** | PCI scope | Cashfree hosted fields — no card data touches our servers |

### Session & Auth

| Token | Storage | TTL |
|-------|---------|-----|
| Access JWT | httpOnly cookie or memory | ~15 min |
| Refresh | httpOnly cookie | ~7 days, rotated |
| Guest cart | Session cookie | 30 days |
| CSRF | Cookie + header double-submit | Session-bound |

**Rule:** Never store tokens in `localStorage`.

### Rate Limiting (Customer-Facing Endpoints)

| Endpoint group | Limit | UX on exceed |
|----------------|-------|--------------|
| Auth login/register | 10/min/IP | "Try again in a moment" |
| Search | 60/min/session | Throttle autocomplete |
| Checkout create | 5/min/user | Block with support link |
| Global API | 100/min/IP | Generic retry |

### Payment Security Boundaries

```text
Browser → Cashfree SDK (PCI) → Payment gateway
              ↓
         Webhook HMAC → API verifies → Order confirmed
```

| Rule | Detail |
|------|--------|
| No card PAN in logs | Ever |
| Order create idempotent | `Idempotency-Key` header |
| Webhook signature | HMAC verify before state change |
| Amount server-authoritative | Client display ≠ charge source |

### XSS & Input

| Surface | Control |
|---------|---------|
| React rendering | Default escape |
| Rich text (PDP) | Sanitized HTML whitelist |
| Search query | Encoded; no reflected HTML |
| CSP | Helmet headers via API + Next |

**Checkout:** Extra scrutiny — no third-party scripts without approval.

---

# Internationalization

**v1 scope:** India-first. This section documents **current defaults** and **expansion readiness** — not full multi-locale implementation.

> **Typography i18n:** [04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md) · **Currency in DB:** INR — [database/01-philosophy.md](./database/01-philosophy.md)

| Dimension | v1 (India) | Future expansion |
|-----------|------------|------------------|
| **Currency** | INR (`₹`) only; `NUMERIC(12,2)` | Multi-currency display + FX table |
| **Locale** | `en-IN` | `hi-IN`, regional languages |
| **Language** | English UI copy | Hindi + Tamil/Telugu/Bengali per roadmap |
| **Timezone** | IST (`Asia/Kolkata`) display | User-local for account timestamps |
| **RTL** | Not required v1 | Logical CSS properties ready — [14_LAYOUT_SYSTEM.md §Future Expansion](./14_LAYOUT_SYSTEM.md#future-expansion) |

### Formatting Rules (v1)

| Type | Format | Example |
|------|--------|---------|
| Currency | `₹` prefix, Indian grouping | `₹1,29,999` |
| Date | DD MMM YYYY | `09 Jul 2026` |
| Phone | +91 E.164 storage; 10-digit display | `98765 43210` |
| PIN code | 6 digits | `560001` |
| GST | Shown in checkout summary | Inclusive/exclusive per policy |

### i18n Architecture (Future)

| Layer | Approach |
|-------|----------|
| Copy | Namespace JSON in `packages/i18n` (planned) |
| URLs | `/en/...` prefix optional; `hreflang` tags |
| SEO | Per-locale meta + sitemap |
| Images | Locale-specific hero optional |
| Legal | Per-jurisdiction policy pages |

### RTL Readiness

| Practice | Status |
|----------|--------|
| Logical properties (`margin-inline`, `padding-inline`) | Prefer in new code |
| Icon mirroring | Directional icons flip in RTL |
| Layout mirror | Grid order via logical properties |
| Typography | Per-locale font stacks in [04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md) v3+ |

**Rule:** Do not hardcode `left`/`right` in new storefront components.

---

# API Versioning Policy

All storefront APIs use **`/v1`** prefix. Full contract details: [discovery/api-contracts.md](./discovery/api-contracts.md) · Swagger: `/v1/docs`.

### Version Rules

| Rule | Policy |
|------|--------|
| **Current version** | `v1` — only version in production storefront |
| **URL format** | `https://api.khilonajunction.com/v1/{resource}` |
| **Response envelope** | `{ success, data, meta?, error? }` |
| **Pagination** | Cursor-based (`cursor`, `limit`) |

### Breaking vs Non-Breaking Changes

| Change type | Classification | Action |
|-------------|----------------|--------|
| Remove field | **Breaking** | New version or deprecation window |
| Rename field | **Breaking** | Same |
| Change field type | **Breaking** | Same |
| Add optional field | Non-breaking | Ship in `v1` |
| Add endpoint | Non-breaking | Ship in `v1` |
| Add enum value | Non-breaking | Client must tolerate unknown values |

### Deprecation Policy

| Phase | Duration | Behaviour |
|-------|----------|-----------|
| **Announce** | T−90 days | `Deprecation` header + changelog + blueprint update |
| **Sunset** | T−30 days | Warning in API response `meta.warnings` |
| **Remove** | T+0 | 410 Gone with migration link |

**Rule:** Storefront (`apps/web`) and mobile clients must pin to documented contracts — no undocumented fields in production UI.

### Backward Compatibility

| Requirement | Detail |
|-------------|--------|
| Mobile/web lag | API supports previous client **≥ 2 release trains** |
| Nullable new fields | Old clients ignore |
| Feature flags | Gate client use of new endpoints until stable |
| Webhook payloads | Version in header; dual-parse during migration |

### Future `v2` Triggers

- Multi-currency checkout
- Multi-warehouse inventory model change
- Auth model overhaul

**Governance:** Breaking changes require EPS update + frontend migration plan before merge.

---

# Non-Functional Requirements (NFR)

Single reference for **operational expectations** — stakeholders, QA, and SRE. Implementation details cross-link to specialized chapters.

| Category | Requirement | Target | Reference |
|----------|-------------|--------|-----------|
| **Availability** | Storefront uptime | **99.9%** monthly (excl. planned maintenance) | Ops runbook |
| **Availability** | API uptime | **99.9%** | `GET /v1/health` |
| **Recovery — RTO** | Restore storefront | **< 1 hour** | [Error Recovery](#error-recovery-architecture) |
| **Recovery — RPO** | Order/payment data loss | **0** (transactional DB) | Database backups |
| **Performance — LCP** | Mobile largest contentful paint | **< 2.5s** p75 | [Performance Architecture](#performance-architecture) |
| **Performance — INP** | Interaction responsiveness | **< 200ms** p75 | [product/vision.md](./product/vision.md) |
| **Performance — CLS** | Layout stability | **< 0.1** | [14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md#layout-performance) |
| **Performance — TTFB** | Time to first byte | **< 600ms** p75 | [VISION.md §34](./VISION.md#34-performance-philosophy--budget) |
| **Performance — API** | Catalog read p95 | **< 150ms** | [VISION.md §34](./VISION.md#34-performance-philosophy--budget) |
| **Scalability** | Concurrent users (v1) | **10K** on monolith | [architecture/technical-architecture.md](./architecture/technical-architecture.md) |
| **Scalability** | Horizontal path | Search + notifications extract first | Same |
| **Bundle size** | Initial JS (storefront) | **< 150KB** gzip (route shell) | Homepage budget |
| **Bundle size** | Checkout route | **< 250KB** gzip | Payment SDK excluded |
| **Browser support** | P0 browsers | Chrome, Safari, Edge, Firefox, Samsung Internet — latest 2 majors | [15_RESPONSIVE_SYSTEM.md §Browser Support Policy](./15_RESPONSIVE_SYSTEM.md#browser-support-policy) |
| **Device coverage** | Required QA devices | iPhone SE, Pixel 7, Galaxy A54, iPad Mini, MacBook | [15 §Device Matrix](./15_RESPONSIVE_SYSTEM.md#device-matrix) |
| **Accessibility** | Compliance | **WCAG 2.2 AA**; Lighthouse a11y **≥ 95** | [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md) |
| **Accessibility** | Touch targets | **44×44px** minimum mobile | [16 §Touch Targets](./16_ACCESSIBILITY_SYSTEM.md#touch-targets) |
| **Security** | Transport | HTTPS only | [Security References](#security-references) |
| **Security** | PCI scope | Zero card storage | Cashfree boundary |
| **Observability** | Error tracking | 100% checkout errors logged | Sentry (planned) |
| **Observability** | Uptime monitoring | 1-min synthetic homepage | External monitor |

### NFR Review Cadence

| Cadence | Activity |
|---------|----------|
| Per release | Lighthouse + axe CI gates |
| Monthly | CWV p75 dashboard review |
| Quarterly | Device matrix + browser policy review |
| Annually | NFR target revision |

---

# Analytics Event Catalog

Standard events for funnel analysis (GA4-compatible naming).

> **Event format:** [Event Taxonomy](#event-taxonomy) — all events must follow canonical schema.

| Event | Trigger | Key params |
|-------|---------|------------|
| `page_view` | Every page | `page_title`, `page_location` |
| `view_item_list` | PLP impression | `item_list_id`, `items[]` |
| `select_item` | Product card click | `item_id` |
| `view_item` | PDP view | `item_id`, `price` |
| `add_to_cart` | ATC | `item_id`, `quantity` |
| `remove_from_cart` | Remove line | `item_id` |
| `view_cart` | Cart page | `value`, `items[]` |
| `begin_checkout` | Checkout start | `value`, `items[]` |
| `add_shipping_info` | Shipping step complete | — |
| `add_payment_info` | Payment step complete | `payment_type` |
| `purchase` | Order success | `transaction_id`, `value` |
| `search` | Search submit | `search_term` |
| `login` | Auth success | `method` |
| `sign_up` | Registration | — |

---

## Event Taxonomy

All analytics events use a **canonical envelope** so data stays consistent as the product grows.

### Standard Event Format

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `category` | string | Yes | Domain: `commerce`, `search`, `auth`, `navigation`, `error`, `experiment` |
| `action` | string | Yes | Verb: `view`, `click`, `add`, `remove`, `submit`, `purchase`, `fail` |
| `label` | string | No | Human-readable identifier — product slug, section name |
| `value` | number | No | Monetary or numeric — price, cart total, result count |
| `context` | object | Yes | Page and entity context (see below) |
| `user_type` | enum | Yes | `guest` · `logged_in` · `returning` |
| `experiment` | object | No | `{ experiment_id, variant_id }` — [Experimentation Framework](#experimentation-framework) |
| `device` | object | Yes | `{ category, viewport, os }` — [15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md) |

### Context Object (required fields)

| Key | Example | Notes |
|-----|---------|-------|
| `page_type` | `pdp`, `homepage`, `checkout` | Matches blueprint page |
| `page_path` | `/products/lego-set` | No PII |
| `slot_id` | `pdp_fbt` | For recommendation events |
| `item_id` | SKU / product UUID | Commerce events |
| `item_list_id` | `home_trending` | List impressions |
| `search_term` | User query | Hash if policy requires |

### Naming Convention

```text
{category}_{action}

Examples:
  commerce_view_item
  commerce_add_to_cart
  search_submit
  error_recovery_shown
```

GA4 mappings may alias (e.g. `add_to_cart`) but **internal pipeline** uses full taxonomy.

### User Type Derivation

| `user_type` | Condition |
|-------------|-----------|
| `guest` | No auth cookie |
| `logged_in` | Valid session, first order pending |
| `returning` | ≥ 1 completed order |

### Device Category

| `device.category` | Viewport |
|-------------------|----------|
| `small_mobile` | < 375 |
| `mobile` | 375–767 |
| `tablet` | 768–1023 |
| `laptop` | 1024–1279 |
| `desktop` | ≥ 1280 |

### Event Quality Rules

| Rule | Detail |
|------|--------|
| No PII in events | No email, phone, full address |
| Consent gating | Marketing/analytics per cookie consent |
| Duplicate prevention | `purchase` once per `transaction_id` |
| Error events | Always include `error_code`, `recovery_action` |
| Experiment events | Include `experiment` when in active test |

**Ownership:** Analytics schema changes require product + data review before merge.

---

# Governance

| Change | Owner | Review |
|--------|-------|--------|
| New storefront page | Product + design | Blueprint update required |
| Homepage section order | Product + brand | VISION §27 alignment |
| Checkout flow change | Product + eng + legal | Conversion impact |
| API contract change | Backend + frontend | [discovery/api-contracts.md](./discovery/api-contracts.md) |
| SEO template change | Marketing + eng | [seo/strategy.md](./seo/strategy.md) |
| Feature flag promotion ON → GA | Product + eng | Blueprint + fallback verified |
| New experiment | Product + analytics | [Experimentation Framework](#experimentation-framework) |
| New recommendation slot | Merchandising + eng | [Recommendation Engine](#recommendation-engine-architecture) |
| AI assistant exposure | AI lead + legal | [Future AI Architecture](#future-ai-architecture) guardrails |
| Performance strategy change | Frontend platform | [Performance Architecture](#performance-architecture) |
| Security control change | Eng + security | [Security References](#security-references) |
| Analytics schema change | Product + data | [Event Taxonomy](#event-taxonomy) |
| i18n expansion | Product + eng | [Internationalization](#internationalization) |
| API breaking change | Backend + frontend | [API Versioning Policy](#api-versioning-policy) |
| NFR target change | Product + eng + ops | [Non-Functional Requirements](#non-functional-requirements-nfr) |

---

# Appendices

Quick-reference inventories. **Authoritative detail** remains in linked docs — appendices stay synchronized on each EPS minor version.

---

## Appendix A: Route Inventory

| Route | Page | Rendering | Index |
|-------|------|-----------|-------|
| `/` | Homepage | ISR 60s | Yes |
| `/products/{slug}` | PDP | ISR webhook | Yes |
| `/categories` | Category index | ISR 300s | Yes |
| `/categories/{slug}` | Category PLP | ISR 300s | Yes |
| `/categories/{parent}/{child}` | Subcategory PLP | ISR 300s | Yes |
| `/collections/{slug}` | Collection PLP | ISR 300s | Yes |
| `/brands` | Brand index | ISR 300s | Yes |
| `/brands/{slug}` | Brand PLP | ISR 300s | Yes |
| `/search` | Search results | SSR | Conditional |
| `/explore/{type}/{slug}` | Discovery landing | ISR | Yes |
| `/shop-by-age/{range}` | Age hub | ISR | Yes |
| `/occasions/{slug}` | Festival landing | ISR | Yes |
| `/offers` | Promotions PLP | ISR | Yes |
| `/collections/new-arrivals` | New arrivals | ISR | Yes |
| `/collections/best-sellers` | Best sellers | ISR | Yes |
| `/cart` | Cart | Dynamic | No |
| `/checkout` | Checkout | Dynamic | No |
| `/checkout/success` | Order success | Dynamic | No |
| `/login` | Login | Dynamic | No |
| `/register` | Register | Dynamic | No |
| `/forgot-password` | Password reset | Dynamic | No |
| `/account` | Account overview | Dynamic | No |
| `/account/orders` | Order history | Dynamic | No |
| `/account/orders/{id}` | Order detail + Journey | Dynamic | No |
| `/account/wishlist` | Wishlist | Dynamic | No |
| `/account/profile` | Profile | Dynamic | No |
| `/account/addresses` | Addresses | Dynamic | No |
| `/about` | About | SSG | Yes |
| `/contact` | Contact | SSG | Yes |
| `/faq` | FAQ | SSG | Yes |
| `/blog` | Blog index | ISR | Yes |
| `/blog/{slug}` | Blog post | ISR | Yes |
| `/gift-cards` | Gift cards | Dynamic | Yes |
| `/shipping-policy` | Policy | SSG | Yes |
| `/sitemap.xml` | Sitemap index | Dynamic | Yes |
| `/robots.txt` | Robots | Static | — |

*App Router map:* [apps/web/docs/routing.md](../apps/web/docs/routing.md)

---

## Appendix B: API Inventory

Storefront-facing **`/v1`** endpoints. Admin endpoints excluded.

| Domain | Methods | Endpoints |
|--------|---------|-----------|
| **Discovery** | GET | `/discovery`, `/discovery/{type}`, `/discovery/{type}/{slug}` |
| **Catalog** | GET | `/products`, `/products/{slug}`, `/categories`, `/categories/{slug}`, `/brands`, `/brands/{slug}`, `/collections/{slug}` |
| **Search** | GET | `/search`, `/search/suggest` |
| **Search (AI)** | POST | `/search/ai` — flag `ai_search` |
| **Cart** | GET, POST, PATCH, DELETE | `/cart`, `/cart/items`, `/cart/items/{id}`, `/cart/coupon`, `/cart/merge`, `/cart/items/{id}/save`, `/cart/saved/{id}/restore` |
| **Checkout** | POST | `/checkout/validate`, `/checkout/orders` |
| **Orders** | GET, POST | `/orders`, `/orders/{id}`, `/orders/{id}/cancel` |
| **Payments** | POST | `/payments/session`, `/payments/verify` |
| **Shipping** | GET | `/shipping/methods`, `/shipping/estimate` |
| **Wishlist** | GET, POST, DELETE | `/wishlist`, `/wishlist/{productId}` |
| **Auth** | POST | `/auth/login`, `/auth/register`, `/auth/logout`, `/auth/refresh`, `/auth/forgot-password`, `/auth/reset-password` |
| **Users** | GET, PATCH | `/users/me`, `/users/me/addresses` |
| **Reviews** | GET, POST | `/products/{id}/reviews` |
| **Recommendations** | GET | `/recommendations?slot=` — flag `recommendations` |
| **CMS** | GET | `/cms/homepage`, `/cms/announcements/active` |
| **Marketing** | POST | `/marketing/subscribe` |
| **Support** | POST | `/support/tickets` |
| **Returns** | POST | `/returns`, `/returns/{id}` |
| **Stock alerts** | POST | `/stock-alerts` |
| **Health** | GET | `/health` |

*Contracts:* [discovery/api-contracts.md](./discovery/api-contracts.md) · **Versioning:** [API Versioning Policy](#api-versioning-policy)

---

## Appendix C: Component Inventory

Storefront components by area. **Full specs:** [11_COMPONENT_LIBRARY.md Appendix D](./11_COMPONENT_LIBRARY.md#appendix-d-complete-component-spec-registry).

| Area | Components |
|------|------------|
| **Layout** | `Header`, `Footer`, `AnnouncementBar`, `Container`, `Grid`, `Section`, `Breadcrumb` |
| **Navigation** | `MegaMenu`, `Sheet` (drawer), `SearchInput`, `CommandPalette` |
| **Home** | `HeroCarousel`, `HeroBanner`, `PlatformGrid`, `AgeRail`, `ArrivalBoard`, `FeaturedCollections`, `ProductRails`, `BrandStrip`, `WhyKhilona`, `ReviewCarousel`, `NewsletterForm` |
| **Commerce** | `ProductCard`, `ProductGallery`, `ProductPricing`, `VariantSelector`, `AddToCartButton`, `ProductStickyBar`, `WishlistButton`, `QuantityStepper`, `Price`, `Badge`, `Rating` |
| **PLP** | `ProductGrid`, `FilterSheet`, `FilterSidebar`, `SortSelect`, `Pagination`, `EmptyState` |
| **Cart / Checkout** | `CartLineItem`, `CartSummary`, `CouponInput`, `CartTrustStrip`, `CheckoutForm`, `CheckoutSteps`, `OrderSummary`, `CheckoutAuthChoice` |
| **Account** | `JourneyTracker`, `JourneyTimeline`, `OrderCard`, `AddressCard`, `AddressForm`, `ProfileForm`, `WishlistGrid` |
| **Trust / Content** | `TrustFeature`, `FAQ` (`Accordion`), `ContactForm`, `NewsletterForm` |
| **Feedback** | `Toast`, `Alert`, `Dialog`, `Skeleton`, `Spinner`, `Progress` |
| **Railway** | `PlatformDivider`, `RailwayTrackDivider`, `StationBanner` |
| **Brand** | `BrandLogo` — [06_LOGO_GUIDELINES.md](./06_LOGO_GUIDELINES.md) |

**Packages:** `@repo/ui/patterns/*` · `apps/web/components/*`

---

## Appendix D: Analytics Event Inventory

All events use [Event Taxonomy](#event-taxonomy) envelope. GA4 aliases in parentheses.

| Event | Category | Action | GA4 alias | Page / trigger |
|-------|----------|--------|-----------|----------------|
| `page_view` | navigation | view | `page_view` | All pages |
| `view_item_list` | commerce | view | `view_item_list` | PLP |
| `select_item` | commerce | click | `select_item` | Product card |
| `view_item` | commerce | view | `view_item` | PDP |
| `add_to_cart` | commerce | add | `add_to_cart` | PDP, PLP quick add |
| `remove_from_cart` | commerce | remove | `remove_from_cart` | Cart |
| `view_cart` | commerce | view | `view_cart` | Cart |
| `begin_checkout` | commerce | submit | `begin_checkout` | Checkout entry |
| `add_shipping_info` | commerce | submit | `add_shipping_info` | Shipping step |
| `add_payment_info` | commerce | submit | `add_payment_info` | Payment step |
| `purchase` | commerce | purchase | `purchase` | Success |
| `search_focus` | search | view | — | Search open |
| `search_submit` | search | submit | `search` | Search enter |
| `search_result_click` | search | click | — | Autocomplete / results |
| `search_zero_results` | search | view | — | Empty results |
| `ai_search_submit` | search | submit | — | AI mode — flag |
| `login` | auth | submit | `login` | Auth success |
| `sign_up` | auth | submit | `sign_up` | Register |
| `platform_click` | navigation | click | — | Homepage passion grid |
| `hero_cta_click` | navigation | click | — | Homepage hero |
| `newsletter_signup` | navigation | submit | — | Newsletter |
| `recommendation_impression` | commerce | view | — | Recommendation rails |
| `recommendation_click` | commerce | click | — | Recommendation rails |
| `recommendation_atc` | commerce | add | — | Recommendation ATC |
| `checkout_error` | error | fail | — | Payment failure |
| `error_recovery_shown` | error | view | — | Retry banner |
| `retry_clicked` | error | click | — | User retry |
| `offline_detected` | error | view | — | Offline banner |
| `experiment_exposure` | experiment | view | — | A/B bucket |

---

# Versioning

| Version | Scope |
|---------|-------|
| 1.0 | Complete storefront blueprint — all customer pages |
| 1.1 | Emotional journey; personalization; offline; experimentation; feature flags; recommendation + search + AI architecture |
| 1.2 | Error recovery; performance architecture; security; event taxonomy; i18n readiness |
| 1.3 | State machines; API versioning; NFR; design token refs; appendices — **EPS final** |
| Minor | New page, route, API, or event — update appendices |
| Major | Journey architecture change |

---

## Storefront Review Checklist

| ☐ | Item |
|---|------|
| ☐ | Page has all blueprint fields documented |
| ☐ | Components exist or flagged in [11_COMPONENT_LIBRARY.md](./11_COMPONENT_LIBRARY.md) |
| ☐ | Layout matches [14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md) |
| ☐ | Responsive spec in [15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md) |
| ☐ | A11y P0 path clear — [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md) |
| ☐ | CWV layout rules applied |
| ☐ | SEO meta + schema defined |
| ☐ | Analytics events listed |
| ☐ | Anti-patterns documented |
| ☐ | API contracts aligned |
| ☐ | Feature flag + fallback defined for new capabilities |
| ☐ | Recommendation slot registered if adding rails |
| ☐ | Emotional stage identified for new flows |
| ☐ | Error recovery path defined — [Error Recovery](#error-recovery-architecture) |
| ☐ | Performance: RSC boundary + cache strategy documented |
| ☐ | Security boundaries for auth/checkout reviewed |
| ☐ | Analytics events use [Event Taxonomy](#event-taxonomy) |
| ☐ | State transitions match [State Machine Diagrams](#state-machine-diagrams) |
| ☐ | Appendices A–D updated if routes/APIs/components/events change |

---

*Khilona Junction Storefront Blueprint v1.3 · Enterprise Product Specification · The Station of Joy*
