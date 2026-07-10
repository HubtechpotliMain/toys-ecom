# Khilona Junction — Typography System

**Complete Type Specification for Product, Engineering, and Design**

*Version 1.0*

---

## Document Authority

| Document | Role |
|----------|------|
| **[VISION.md](./VISION.md)** | Strategic intent — premium positioning, accessibility goals, mobile-first commerce |
| **[02_BRAND_GUIDELINES.md](./02_BRAND_GUIDELINES.md)** | Brand typography summary — font families, core scale, component rules (§11) |
| **[03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md)** | Token architecture — how type values are named, stored, and distributed |
| **04_TYPOGRAPHY.md** (this document) | **Complete typography system** — scale, hierarchy, responsive behaviour, usage, governance |

**Rules:**

1. If this document conflicts with **VISION.md**, VISION wins.
2. **Font family selection and brand rationale** → [02_BRAND_GUIDELINES.md §11](./02_BRAND_GUIDELINES.md#11-typography). Do not re-litigate font choices here — this document **extends** them into a full system.
3. **Raw token values and Tailwind mapping** → [03_DESIGN_TOKENS.md §19 & Appendix B](./03_DESIGN_TOKENS.md#19-typescript-token-structure). Reference tokens; do not redefine hex/rem values duplicated there.
4. **Voice, button copy, and microcopy rules** → [02_BRAND_GUIDELINES.md §7](./02_BRAND_GUIDELINES.md#7-writing-guidelines).

**Audience:** Designers, frontend engineers, product designers, AI agents, future developers.

**Implementation source:** `packages/config/tokens/typography.ts` · `packages/ui/src/globals.css` · `apps/web/app/layout.tsx`

---

# 1. Typography Philosophy

## Why Typography Matters

Typography is the **primary interface** of an e-commerce product. Before a customer evaluates photography, price, or trust badges, they read headlines, labels, and descriptions. For Khilona Junction — a premium destination, not a discount marketplace — type carries the same weight as store fixtures in a flagship retail space.

Poor typography signals cheap. Inconsistent typography signals disorganized. Childish typography signals "kids' website," not "premium store for every age."

## Reading Experience

Our customers read in high-distraction contexts: mobile at night, gift-shopping under time pressure, collectors comparing specifications. Typography must:

- **Scan fast** — clear hierarchy, predictable patterns
- **Read comfortably** — adequate size, line height, and measure
- **Reduce cognitive load** — one primary idea per heading level

## Brand Perception

Typography reinforces [VISION.md §22](./VISION.md#22-typography-philosophy):

| Quality we want | How type delivers it |
|-----------------|----------------------|
| **Premium** | Confident display weight, generous whitespace, restrained scale |
| **Modern** | Geometric sans families, no decorative faces |
| **Minimal** | Two families maximum; no outline/shadow tricks |
| **Elegant** | Tight display tracking, calm body rhythm |
| **Trustworthy** | Legible body at 16px+, consistent hierarchy |

## Trust

Parents and gift buyers associate **clarity with safety**. Illegible fine print, cramped product names, or chaotic heading sizes erode confidence as quickly as a broken checkout. Typography is a trust surface.

## Performance

Type is a performance asset when managed correctly:

- **Two Google Font families** (Manrope + Inter) with `display: swap` — see §2
- **No webfont for every weight** — load only required subsets
- **System fallbacks** prevent invisible text during load
- **Utility classes** over runtime font calculation

*Performance budgets: [VISION.md §34](./VISION.md#34-performance-philosophy--budget)*

## Accessibility

Typography and accessibility are inseparable. Minimum body size, contrast-ready weights, zoom-safe inputs, and semantic heading order are ship requirements — not polish.

*Goals: [VISION.md §33](./VISION.md#33-accessibility-philosophy)*

## Relationship with Design Tokens

| Layer | Document | Responsibility |
|-------|----------|----------------|
| Meaning | Brand Guidelines §11 | Which families, why, core rules |
| Structure | 03_DESIGN_TOKENS.md | `fontSize`, `fontFamily`, `fontWeight` exports |
| Application | This document | When to use each role, responsive behaviour, page hierarchy |

## Relationship with Brand Guidelines

Brand Guidelines define **what fonts we use and the core scale**. This document defines **how to apply them across every surface** — including roles not yet codified as tokens (table headers, footer links, admin density).

---

# 2. Font Selection

> **Brand decision record:** [02_BRAND_GUIDELINES.md §11 — Font Stack](./02_BRAND_GUIDELINES.md#11-typography)

## Primary Font — Display / Headings

| Property | Value |
|----------|-------|
| **Family** | **Manrope** |
| **Role** | Headlines, section titles, hero copy, `h1`–`h3` |
| **CSS variable** | `--font-display` |
| **Tailwind** | `font-display` |

**Why selected:** Geometric confidence with slightly rounded terminals — premium without playfulness. Aligns with orange + navy logo. Distinct from generic e-commerce defaults.

## Secondary Font — Body / UI

| Property | Value |
|----------|-------|
| **Family** | **Inter** |
| **Role** | Body copy, UI labels, buttons, navigation, forms, tables |
| **CSS variable** | `--font-sans` |
| **Tailwind** | `font-sans` |

**Why selected:** Exceptional x-height and clarity at 14–16px on mobile screens — critical for Indian mobile-first traffic. Neutral enough to let product photography dominate.

## Tertiary Font — Mono (Sparingly)

| Property | Value |
|----------|-------|
| **Family** | System monospace stack |
| **Role** | Order IDs, SKUs, API keys, spec tables |
| **CSS variable** | `--font-mono` |
| **Tailwind** | `font-mono` |

**Rule:** Mono is functional, never decorative. Not a third brand voice.

## Fallback Fonts

```text
Display:  Manrope → system-ui → sans-serif
Body:     Inter → system-ui → sans-serif
Mono:     ui-monospace → monospace
```

Fallbacks ensure text renders immediately if webfonts delay — supporting perceived performance.

## Variable Fonts

| Status | Decision |
|--------|----------|
| **Current** | Static weights via `next/font/google` (400, 500, 600, 700) |
| **Future** | Variable Manrope/Inter acceptable if weight range is subset-controlled |
| **Rule** | Do not load full variable axes "just in case" — weight budget matters |

## Google Fonts

| Font | Subset | Weights loaded | Loader |
|------|--------|----------------|--------|
| Manrope | `latin` | 600, 700 (display use) | `next/font/google` |
| Inter | `latin` | 400, 500, 600, 700 | `next/font/google` |

**Future Indic:** When Hindi/regional support ships, add dedicated Indic families — do not stretch Latin fonts. See §14.

## Performance Considerations

| Practice | Rationale |
|----------|-----------|
| `display: swap` | Text visible during font load |
| `preload: true` on storefront | Hero headline renders with correct face |
| Max 2 families | Fewer HTTP requests, smaller CSS |
| No icon fonts for UI | Use Lucide SVG — see Brand Guidelines §15 |
| Subset `latin` only until i18n | Reduces payload |

## Why Other Fonts Were Rejected

| Font | Reason rejected |
|------|-----------------|
| **Comic Sans / Baloo / Bubble faces** | Childish — contradicts premium, all-ages positioning |
| **Poppins** | Overused in Indian startups; generic "D2C template" feel |
| **Roboto** | Android-default association; cold vs. warm brand |
| **Playfair Display** | Serif editorial — wrong for mobile commerce UI |
| **DM Sans** | Valid alternative (v1.0) — superseded by Manrope for logo alignment; documented in Brand Guidelines |
| **Outfit / Plus Jakarta** | Strong but trend-cyclical; Manrope is more distinctive at display sizes |
| **System-only (no webfont)** | Inconsistent cross-device; undermines flagship perception |

---

# 3. Type Scale

The type scale is **modular**, built on rem units at 16px root. Token names map to `packages/config/tokens/typography.ts`.

## Display Roles

| Role | Token | Size | Line height | Weight | Tracking | Use |
|------|-------|------|-------------|--------|----------|-----|
| **Display XL** | `display-xl` | 48px / 3rem | 1.1 | 700 | -0.02em | Homepage hero (desktop), campaign landings |
| **Display LG** | `display-lg` | 36px / 2.25rem | 1.15 | 700 | -0.02em | Section heroes, major page titles |
| **Display MD** | *(composed)* | 30px / 1.875rem | 1.15 | 700 | -0.02em | Tablet hero, editorial features — responsive step between LG and page title |

*Display MD is achieved via responsive class composition (`text-3xl` at `md:`) until promoted to a dedicated token.*

## Heading Roles (Semantic HTML)

| HTML | Token | Size | Line height | Weight | Tracking | Use |
|------|-------|------|-------------|--------|----------|-----|
| **H1** | `display-xl` → `display-lg` (responsive) | 48px → 36px → 32px | 1.1–1.15 | 700 | -0.02em | One per page — page title or hero |
| **H2** | `section-title` / `display-lg` | 36px | 1.15 | 700 | -0.02em | Section breaks, collection headers |
| **H3** | `heading-lg` | 24px / 1.5rem | 1.3 | 600 | 0 | Subsections, PDP blocks |
| **H4** | `heading-md` | 20px / 1.25rem | 1.35 | 600 | 0 | Card group titles, sidebar modules |
| **H5** | `body-lg` + semibold | 18px / 1.125rem | 1.6 | 600 | 0 | Minor headings, filter groups |
| **H6** | `body-sm` + semibold | 14px / 0.875rem | 1.5 | 600 | 0 | Dense UI headings, table groups |

**Rule:** Never skip heading levels for visual convenience (`h1` → `h4`). Adjust **token**, not **tag**.

## Body Roles

| Role | Token | Size | Line height | Weight | Use |
|------|-------|------|-------------|--------|-----|
| **Body XL** | `body-lg` | 18px / 1.125rem | 1.6 | 400 | Editorial intros, campaign copy |
| **Body LG** | `body-lg` | 18px | 1.6 | 400 | Long-form descriptions (short blocks) |
| **Body** | `body-md` | 16px / 1rem | 1.6 | 400 | Default paragraphs, UI descriptions |
| **Body Small** | `body-sm` | 14px / 0.875rem | 1.5 | 400 | Secondary text, meta, helper copy |
| **Caption** | `tiny` | 11px / 0.6875rem | 1.4 | 500 | Legal, timestamps, footnotes |
| **Overline** | `label` + uppercase | 12px / 0.75rem | 1.4 | 500 | 0.05em | Platform tags, category eyebrows, "New Arrivals" |

## Commerce Roles

| Role | Token | Size | Line height | Weight | Color token | Use |
|------|-------|------|-------------|--------|-------------|-----|
| **Product title (card)** | `product-name` | 14px | 1.35 | 600 | `surface-ink` | PLP grid — 2-line clamp |
| **Product title (PDP)** | `heading-md` → `heading-lg` | 20–24px | 1.3–1.35 | 600 | `surface-ink` | Full product name |
| **Price** | `price` | 16px | 1.2 | 700 | `joy-700` | Current selling price |
| **Compare-at** | `price-compare` | 12px | 1.4 | 400 | `ink-muted` + strikethrough | MRP / was price |
| **Discount** | `discount` | 12px | 1.4 | 600 | `spark-600` | "% off" badge text |

## UI Component Roles

| Role | Family | Size | Weight | Case | Token / class |
|------|--------|------|--------|------|---------------|
| **Button** | Inter | 14px | 600 | Sentence | `text-sm font-semibold` |
| **Button LG** | Inter | 16px | 600 | Sentence | `text-base font-semibold` |
| **Navigation** | Inter | 14px | 500 | Sentence | `text-sm font-medium` |
| **Label** | Inter | 14px | 500 | Sentence | `text-sm font-medium` |
| **Input** | Inter | 16px | 400 | — | `text-base` — **minimum on mobile** |
| **Badge** | Inter | 12px | 500–600 | Sentence | `text-xs font-medium` |
| **Table header** | Inter | 12px | 600 | Sentence | `text-xs font-semibold text-ink-muted` |
| **Table cell** | Inter | 14px | 400 | — | `text-sm` |
| **Footer link** | Inter | 14px | 400 | Sentence | `text-sm text-ink-muted` |
| **Footer heading** | Manrope | 14px | 600 | Sentence | `text-sm font-semibold font-display` |

---

# 4. Responsive Typography

Mobile-first: base styles target **375px**. Scale up with breakpoints from [03_DESIGN_TOKENS.md §13](./03_DESIGN_TOKENS.md#13-breakpoints).

## Mobile (< 640px)

| Role | Size | Notes |
|------|------|-------|
| Hero H1 | 32–36px | `display-lg` or fluid clamp |
| Section title | 28px | One step below desktop |
| Body | **16px minimum** | Never 14px for primary reading |
| Product name | 14px | Card density |
| Price | 16px | Unchanged — commerce priority |

## Tablet (768px – 1023px)

| Role | Size | Notes |
|------|------|-------|
| Hero H1 | 36–40px | Transitional |
| Section title | 32–36px | `display-lg` |
| Body | 16–18px | `body-md` / `body-lg` for editorial |
| Navigation | 14px | May expand to horizontal mega-menu |

## Laptop (1024px – 1279px)

| Role | Size | Notes |
|------|------|-------|
| Hero H1 | 48px | Full `display-xl` |
| Section title | 36px | `section-title` |
| Body | 16px default | 18px for editorial zones |

## Desktop (1280px+)

| Role | Size | Notes |
|------|------|-------|
| Hero H1 | 48px | Cap line length with container |
| Section title | 36px | Consistent — do not inflate further |
| Body | 16–18px | 18px for blog/editorial only |

## Fluid Typography

For hero headlines, prefer **fluid scaling** over many discrete breakpoints:

| Pattern | Recommended clamp | Maps to |
|---------|---------------------|---------|
| Hero display | `clamp(2rem, 4vw + 1rem, 3rem)` | 32px → 48px | Display LG → XL |
| Section title | `clamp(1.75rem, 2vw + 1rem, 2.25rem)` | 28px → 36px | Section title |

**Philosophy:** Fluid type reduces breakpoint maintenance. Reserve discrete tokens for **UI components** (buttons, labels) where pixel precision matters.

## Scaling Strategy

| Do | Don't |
|----|-------|
| Scale display and section titles | Scale body text below 16px on mobile |
| Reduce heading size on small screens | Compress line-height below token spec |
| Use fluid clamp for heroes | Use viewport units alone without min/max |
| Keep price and CTA sizes stable | Shrink prices to fit cards |

---

# 5. Line Heights

Line height (leading) is **paired with font size in tokens** — do not override arbitrarily.

| Category | Ratio | Tokens | Rationale |
|----------|-------|--------|-----------|
| **Display** | 1.1 – 1.15 | `display-xl`, `display-lg`, `section-title` | Tight — large type needs less leading |
| **Headings** | 1.3 – 1.35 | `heading-lg`, `heading-md` | Balanced for 2-line titles |
| **Body** | 1.5 – 1.6 | `body-md`, `body-lg`, `body-sm` | Comfortable paragraph reading |
| **Commerce** | 1.2 – 1.35 | `price`, `product-name` | Compact — numeric and card density |
| **Labels** | 1.4 | `label`, `tiny` | Small text needs proportionally more air |

**Rule:** If text feels cramped, **widen measure or reduce font size** — not line-height below 1.4 for body copy.

---

# 6. Letter Spacing

| Role | Tracking | Token |
|------|----------|-------|
| Display / section titles | **-0.02em** | `display-xl`, `display-lg`, `section-title` |
| Headings H3–H6 | **0** (default) | `heading-*`, `body-*` |
| Labels / overlines | **+0.05em** | `label` |
| Body | **0** | All body tokens |
| All-caps overlines | **+0.05em – 0.08em** | Platform tags only |

**Never:**

- Positive tracking on display headlines (weakens confidence)
- Negative tracking on body text (harms readability)
- Letter-spacing as a substitute for hierarchy

---

# 7. Font Weights

| Token | Value | Use |
|-------|-------|-----|
| `normal` | 400 | Body copy, inputs, table cells |
| `medium` | 500 | Navigation, labels, badges, captions |
| `semibold` | 600 | Subheadings, product names, buttons, table headers |
| `bold` | 700 | Display, prices, section titles |

**Rules:**

- Display roles use **700 only** — not 800/900 (too heavy for premium calm)
- Body uses **400** — not 300 (too thin on mobile LCD)
- **One weight step** between adjacent hierarchy levels — avoid 400 headline next to 700 subhead

---

# 8. Reading Width

Ideal measure (line length) is critical for premium long-form perception.

## Ideal Line Length

| Context | Characters | Max width |
|---------|------------|-----------|
| **Body copy** | 60–75 | `max-w-prose` (~65ch) |
| **Product description** | 55–70 | `max-w-2xl` within PDP column |
| **Marketing editorial** | 60–75 | `max-w-prose` centered |
| **Legal / policy** | 65–80 | `max-w-3xl` — readability over brevity |

*Source: [VISION.md §22](./VISION.md#22-typography-philosophy), Brand Guidelines §11*

## By Surface

| Surface | Width strategy |
|---------|----------------|
| **Blog / editorial** | Narrow column (`prose`), 18px body-lg, generous `py` |
| **Product description** | Full PDP content column; short paragraphs; bullet specs |
| **Checkout** | Single column, 16px body, no wide prose — action-focused |
| **Documentation (admin)** | Slightly wider (`max-w-3xl`) for tables and code |
| **Homepage marketing** | Short blocks only — headlines do the work |

**Rule:** Headlines may span full container width. **Paragraphs** must be constrained.

---

# 9. Typography Tokens

> **Do not redefine token values here.** See [03_DESIGN_TOKENS.md Appendix B](./03_DESIGN_TOKENS.md#appendix-b-typography-tokens-reference-only).

## Token → Role Mapping

| Token key | CSS utility | Primary roles |
|-----------|-------------|---------------|
| `display-xl` | `text-display-xl` | H1 hero desktop |
| `display-lg` | `text-display-lg` | H1 mobile, H2 |
| `section-title` | `text-section-title` | Homepage sections |
| `heading-lg` | `text-heading-lg` | H3, page titles |
| `heading-md` | `text-heading-md` | H4, PDP title |
| `body-lg` | `text-body-lg` | Body XL, editorial |
| `body-md` | `text-body-md` | Default body |
| `body-sm` | `text-body-sm` | Secondary, captions |
| `label` | `text-label` | Overline, tags |
| `tiny` | `text-tiny` | Legal, metadata |
| `product-name` | `text-product-name` | Card titles |
| `price` | `text-price` | Selling price |
| `price-compare` | `text-price-compare` | Strikethrough MRP |
| `discount` | `text-discount` | Promo badge |

## Font Family Tokens

| Token | CSS variable | Utility |
|-------|--------------|---------|
| `fontFamily.display` | `--font-display` | `font-display` |
| `fontFamily.sans` | `--font-sans` | `font-sans` |
| `fontFamily.mono` | `--font-mono` | `font-mono` |

## Composition Rule

Prefer **one token class** over composing `text-sm font-semibold leading-tight` in product code. If a pattern repeats, promote it to a token.

---

# 10. Typography Hierarchy

## Homepage

| Element | Role | Token |
|---------|------|-------|
| Hero headline | H1 | `display-xl` (fluid) · `font-display` |
| Hero subhead | Body | `body-lg` · `font-sans` |
| Section title | H2 | `section-title` |
| Platform card title | H3 | `heading-md` |
| Product card | Commerce | `product-name` + `price` |
| Trust bar | Label | `label` or `body-sm` |

*Homepage constraints: [02_BRAND_GUIDELINES.md §29](./02_BRAND_GUIDELINES.md#29-homepage-philosophy)*

## Collection Page

| Element | Role | Token |
|---------|------|-------|
| Collection title | H1 | `display-lg` |
| Collection description | Body | `body-md`, `max-w-prose` |
| Filter labels | Label | `label` / `body-sm` font-medium |
| Product grid | Commerce | `product-name` + `price` |
| Result count | Caption | `body-sm` muted |

## Product Page (PDP)

| Element | Role | Token |
|---------|------|-------|
| Product name | H1 | `heading-lg` → `heading-md` mobile |
| Price block | Commerce | `price` + `price-compare` + `discount` |
| Variant labels | Label | `text-sm font-medium` |
| Description | Body | `body-md`, constrained width |
| Specs table | Table | `text-xs` headers, `text-sm` cells |
| Add to cart | Button | 16px semibold |

## Admin

| Element | Role | Token |
|---------|------|-------|
| Page title | H1 | `heading-lg` · `font-display` |
| Section headers | H2 | `heading-md` |
| Data tables | Table | `text-sm`, compact — density allowed |
| Form labels | Label | `text-sm font-medium` |
| Sidebar nav | Navigation | `text-sm font-medium` |

**Admin may run one step denser** than storefront — never below 14px for readable content.

## Seller Panel (Future)

Inherits admin hierarchy. Add **mono** for SKU/inventory IDs. Price columns use `price` token at `text-sm`.

## Dashboard

| Element | Role | Token |
|---------|------|-------|
| KPI numbers | Display | `heading-lg` or `display-lg` — numbers only |
| KPI labels | Caption | `body-sm` muted |
| Chart labels | Caption | `tiny` / `text-xs` |

## Forms

| Element | Role | Token |
|---------|------|-------|
| Field label | Label | `text-sm font-medium` |
| Input text | Input | `text-base` (16px) |
| Helper text | Body small | `body-sm` muted |
| Error message | Body small | `body-sm` + semantic color — see 05_COLOR_SYSTEM |

## Checkout

| Element | Role | Token |
|---------|------|-------|
| Step title | H2 | `heading-lg` |
| Order summary product | Commerce | `product-name` at `text-sm` |
| Total price | Price | `price` at `text-lg` |
| Legal microcopy | Caption | `tiny` |

**Checkout typography is functional** — no display faces, no marketing copy blocks.

---

# 11. Accessibility

> **Platform goals:** [VISION.md §33](./VISION.md#33-accessibility-philosophy)

## WCAG

| Requirement | Standard | Typography response |
|-------------|----------|---------------------|
| Text resize | 200% zoom without loss | rem-based scale; no fixed px layouts |
| Contrast | AA minimum | Pair tokens with color system — see [05_COLOR_SYSTEM.md §9](./05_COLOR_SYSTEM.md#9-accessibility) |
| Heading order | Logical `h1`–`h6` | One H1 per page; no level skipping |
| Language | `lang` attribute | `en` today; `hi` future — §14 |

## Contrast

| Text type | Minimum ratio | Pairing |
|-----------|---------------|---------|
| Body on cloud/snow | 4.5:1 | `surface-ink` on `surface-cloud` |
| Large text (≥18px bold / 24px) | 3:1 | Display on light surfaces |
| Muted secondary | 4.5:1 | `ink-muted` verified on snow |
| Price accent | 4.5:1 | `joy-700` on white |

## Minimum Font Size

| Context | Minimum |
|---------|---------|
| Storefront body | **16px** |
| Storefront secondary | 14px |
| Legal / footer | 11px — **exception**, short lines only |
| Form inputs (mobile) | **16px** — prevents iOS auto-zoom |
| Admin dense tables | 12px headers, 14px cells |

## Zoom

At 200% browser zoom:

- Text must reflow without horizontal scroll on body content
- Buttons must remain tappable (44×44px target)
- Display headlines may wrap — design for 2–3 lines max

## Reduced Vision

- Never use **light weight (300)** for essential copy
- Never rely on **color alone** for price/discount meaning — use weight + labels
- Support **user font scaling** — avoid fixed-height text containers that clip

## Touch Devices

- Links and buttons: **14px minimum** label inside 44px touch target
- Adequate spacing between tappable text links (`py-2` minimum)

---

# 12. Writing Rules

> **Full voice and copy guidelines:** [02_BRAND_GUIDELINES.md §6–7](./02_BRAND_GUIDELINES.md#6-brand-voice)

Typography and copy are paired. Type sets expectation; words fulfill it.

## Headings

| Rule | Example |
|------|---------|
| Sentence case | "New arrivals" not "NEW ARRIVALS" |
| One idea per heading | "Shop by passion" ✅ |
| No emoji in headings | ❌ "🚂 New Toys!" |
| `font-display` for H1–H3 | Manrope |

## Subheadings

- Support the heading — do not repeat it
- `body-lg` or `heading-md` weight 600
- Max 2 lines on mobile

## Buttons

| Property | Rule |
|----------|------|
| Case | Sentence case |
| Length | ≤ 3 words when possible |
| Punctuation | No trailing periods; no `!` |
| Font | Inter 14px/600 |

*Copy examples: Brand Guidelines §7 Buttons*

## Labels & Forms

- Every input has a visible label — not placeholder-only
- Required fields marked in label or legend — not color alone
- Error text below field, `body-sm`, specific action

## Errors / Success / Notifications

| Type | Typography |
|------|------------|
| Error | `body-sm`, semibold title + regular detail |
| Success | `body-sm`, calm confirmation |
| Toast | `text-sm`, max 2 lines |
| SMS / push | Plain text — no markdown |

## Product Titles

- Official manufacturer name; title case for brands
- Card: 2-line clamp (`product-name` token)
- PDP: full name, no truncation

## Pricing

| Element | Treatment |
|---------|-----------|
| Current price | `price` token, `joy-700` |
| MRP | `price-compare`, strikethrough |
| Discount | `discount`, spark color — badge only |
| Currency | INR `₹` prefix, no space: `₹1,299` |

---

# 13. Examples

## Good

| Context | Treatment |
|---------|-----------|
| Hero | Manrope 48px, -0.02em, 8 words max |
| Product card | Inter 14px name, 16px bold price, 2-line clamp |
| Section | "Shop by passion" — `section-title`, sentence case |
| Error | "Payment didn't go through. Try again or use a different method." — `body-sm` |
| PDP description | Inter 16px, 65ch width, short paragraphs |

## Bad

| Context | Treatment | Why |
|---------|-----------|-----|
| Hero | 72px all-caps "AMAZING TOYS!!!" | Shouts, childish, not premium |
| Product card | 10px grey name, 24px red price | Hierarchy inverted |
| Body | 14px primary paragraph on mobile | Fails accessibility floor |
| Headings | `h1` styled as `h4` for "aesthetic" | Breaks screen readers |
| Buttons | "CLICK HERE TO BUY NOW!!" | Marketplace tone |

## Before → After

| Before | After |
|--------|-------|
| `font-size: 22px` on page title | `text-heading-lg font-display` |
| `style={{ fontWeight: 800 }}` | `font-bold` (700) on display token |
| Placeholder as only label | `text-sm font-medium` label + 16px input |
| Rainbow heading colors | `text-surface-ink` headline, `text-joy-700` price only |
| Poppins loaded per page | Manrope + Inter via layout only |

---

# 14. Future Scalability

## Localization

| Phase | Plan |
|-------|------|
| **v1** | Latin (English) — Manrope + Inter |
| **v2** | Hindi — add **Noto Sans Devanagari** or **IBM Plex Sans Devanagari** as body fallback |
| **v3+** | Tamil, Telugu, Bengali — per-locale family overrides via `lang` selector |

**Rule:** Indic scripts need ≥16px body and often wider line-height (+0.1). Test measure separately.

## RTL Support

Not required for v1. Architecture readiness:

- Logical properties (`margin-inline`, `text-start`) in components
- Token system is direction-agnostic (rem, not physical left/right)

## Indian Languages

- Never shrink Indic text below 16px to "fit" English layouts
- Allow vertical rhythm expansion — don't fix card heights to Latin metrics
- Numerals: support Devanagari digits where locale requires

## Variable Fonts

Promote when:

- Weight range is controlled (2–3 axes max)
- Payload ≤ current static multi-weight load
- Hinting verified on Android mid-range devices

## Future Mobile App

- Import same token JSON from `@repo/config`
- Map `font-display` → Manrope native / SF Pro Display fallback on iOS
- Map `font-sans` → Inter native / Roboto only as system fallback — not brand choice

---

# 15. Governance

## How Typography Changes Are Approved

| Change type | Approver | Process |
|-------------|----------|---------|
| New token role | Design system lead | PR + update this doc §3 & §9 |
| Font family change | Brand + design system | Update Brand Guidelines §11 first |
| Scale adjustment | Design system lead | Contrast + visual regression |
| One-off page exception | Product lead | Time-boxed; must not merge to components |

## Versioning

| Version | Scope |
|---------|-------|
| **Major** | Font family change, root size change |
| **Minor** | New token role, responsive strategy |
| **Patch** | Line-height tweak, documentation |

Document version in footer. Sync with `typography.ts` changelog in PR.

## Deprecation

1. Mark token deprecated in this document and `typography.ts` comment
2. Specify replacement token
3. Codemod or lint rule where feasible
4. Remove after zero consumers

## Review Process

Every typography-touching PR must confirm:

| # | Check |
|---|-------|
| 1 | Uses token / utility — no arbitrary `text-[17px]` |
| 2 | Heading hierarchy semantic and visual match |
| 3 | Body ≥ 16px on storefront mobile |
| 4 | Max 2 font families |
| 5 | Contrast pairs verified |
| 6 | This document updated if new role added |

---

## Appendix: Quick Reference

```text
Display:   Manrope  —  font-display  —  H1–H3, section titles
Body/UI:   Inter    —  font-sans     —  everything else
Mono:      System   —  font-mono     —  IDs, SKUs only

Hero:      display-xl (48px) → display-lg (36px) mobile
Section:   section-title (36px)
Page:      heading-lg (24px)
Card:      product-name (14px) + price (16px/700)
Body:      body-md (16px/1.6)
Minimum:   16px body mobile · 16px inputs · 14px buttons
Measure:   60–75 characters prose
```

---

*Khilona Junction Typography v1.0 — extends [02_BRAND_GUIDELINES.md](./02_BRAND_GUIDELINES.md) and [03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md)*
