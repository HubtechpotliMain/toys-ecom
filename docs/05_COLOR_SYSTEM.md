# Khilona Junction — Color System

**Complete Color Architecture for Product, Engineering, and Design**

*Version 1.0*

---

## Document Authority

| Document | Role |
|----------|------|
| **[VISION.md](./VISION.md)** | Color philosophy, usage ratios, accessibility goals |
| **[02_BRAND_GUIDELINES.md](./02_BRAND_GUIDELINES.md)** | Brand palette — hex values, strategic roles, interactive states (§10) |
| **[03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md)** | Token architecture — primitives, semantics, CSS variables, Tailwind |
| **[04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md)** | Type + color pairings for text roles |
| **05_COLOR_SYSTEM.md** (this document) | **Complete color system** — scales, surfaces, states, themes, usage, governance |

**Rules:**

1. If this document conflicts with **VISION.md**, VISION wins.
2. **Hex values and brand naming (joy, trust, forest)** → [02_BRAND_GUIDELINES.md §10](./02_BRAND_GUIDELINES.md#10-color-system). Reference, do not duplicate full hex tables.
3. **Token file paths and CSS variable format** → [03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md). Mapping only here.
4. **Text contrast on colors** → coordinate with [04_TYPOGRAPHY.md §11](./04_TYPOGRAPHY.md#11-accessibility).

**Audience:** Designers, frontend engineers, product designers, AI agents, marketing team.

**Implementation source:** `packages/config/tokens/colors.ts` · `brand-colors.ts` · `brand-surfaces.ts` · `packages/ui/src/globals.css`

---

# 1. Color Philosophy

## Role of Color

Color at Khilona Junction serves **three jobs** — in strict priority order:

1. **Clarity** — hierarchy, affordance, state
2. **Trust** — calm, confident, parent-safe
3. **Joy** — warm accent at decisive moments

Color is not decoration. Product photography, packaging, and collectibles provide visual richness. The UI frame stays **neutral and quiet** so merchandise is the hero.

*Strategic intent: [VISION.md §21](./VISION.md#21-color-philosophy)*

## Emotional Impact

| Color role | Emotion | Brand name |
|------------|---------|------------|
| Warm orange | Energy, arrival, CTA confidence | **Joy** |
| Navy blue | Stability, parent confidence | **Trust** |
| Warm neutrals | Calm, premium space | **Cloud / Mist / Ink** |
| Gold | Highlight, delight | **Spark / Sunrise** |
| Violet | Exclusivity, collector | **Wonder** |
| Green | Safety, success | **Forest** |
| Red | Urgency, error only | **Ember** |

## Brand Recognition

The **orange + navy** pairing aligns with the logo (train + wordmark). Customers should associate:

- **Orange** → "Khilona Junction is inviting me to act"
- **Navy** → "This is trustworthy and premium"
- **Warm white** → "This is a flagship store, not a warehouse"

## Accessibility

Color supports WCAG 2.1 AA minimum. Contrast is validated in `contrast.test.ts`. Semantic states never rely on color alone — always pair with icon, label, or pattern.

*Goals: [VISION.md §33](./VISION.md#33-accessibility-philosophy)*

## Performance

- CSS variables (HSL) enable alpha without extra tokens
- Limited palette reduces CSS payload vs. per-page custom colors
- No runtime color math in components

## Relationship with Brand Guidelines

Brand Guidelines answer **why** and **what hex**. This document answers **how scales compose**, **where each level applies**, and **how surfaces and states interact**.

## Relationship with Design Tokens

| Concern | Document |
|---------|----------|
| Brand meaning | 02_BRAND_GUIDELINES §10 |
| File structure, naming, governance | 03_DESIGN_TOKENS |
| Scale purpose, surface system, usage | This document |

---

# 2. Brand Palette

> **Authoritative hex tables:** [02_BRAND_GUIDELINES.md §10](./02_BRAND_GUIDELINES.md#10-color-system)

## Palette Overview

| Role | Brand alias | Primitive | Primary step | Job |
|------|-------------|-----------|--------------|-----|
| **Primary** | Joy | `primary` | 500 `#F97316` | CTAs, brand warmth |
| **Secondary** | Trust | `accent` | 700 `#1E3A8A` | Headlines, links, confidence |
| **Accent** | Spark / Wonder | `warning` / standalone | 500 | Badges, exclusives — sparse |
| **Neutral** | Cloud / Ink | `neutral` | 50–900 | UI chrome, text |
| **Background** | Cloud | `neutral-50` | `#FAFAF8` | Page canvas |
| **Surface** | Snow / Mist | — | `#FFFFFF` / `#F5F5F3` | Cards, sections |
| **Border** | — | `neutral-200` | `#E8E8E4` | Dividers, inputs |
| **Divider** | — | `border` at 60% opacity | Subtle section breaks |
| **Overlay** | Ink | `rgba(26,26,26,0.5)` | Modal scrim |

## Usage Ratio

Per screen: **~80% neutral · ~15% ink/navy · ~5% joy/spark accent**

*Source: Brand Guidelines §10, VISION §21*

## Primary — Joy (Orange)

Logo-aligned energetic warmth. **Moments, not backgrounds.**

| Step | Use summary |
|------|-------------|
| 500 | Default CTA, focus ring base |
| 600 | Hover |
| 700 | Pressed, price text, headline accent |
| 50–200 | Tint washes, subtle highlights |

## Secondary — Trust (Navy)

Parent confidence, editorial authority.

| Step | Use summary |
|------|-------------|
| 700 | Brand navy headlines, trust badges |
| 500–600 | Links, interactive text |
| 50–100 | Info background tints |

## Accent — Spark & Wonder

| Name | Use | Frequency |
|------|-----|-----------|
| **Spark / Sunrise** | Promo, "New", discount badges | ≤1 per section |
| **Wonder** | Collector exclusive, premium drops | Rare, intentional |

## Neutrals

Warm grays — **never cold blue-gray**. The station feels lit by warm light, not hospital fluorescent.

---

# 3. Color Scale

Each brand color uses a **50–900 scale**. The step number indicates intensity, not a specific pixel usage.

## Scale Step Purpose (Universal)

| Step | Purpose | Typical application |
|------|---------|---------------------|
| **50** | Lightest tint | Subtle background wash, selected row hover |
| **100** | Light background | Info banners, chip backgrounds |
| **200** | Soft border / divider | Tinted borders on colored surfaces |
| **300** | Decorative accent | Illustrations, charts (secondary) |
| **400** | Mid-light accent | Icon fills on tinted backgrounds |
| **500** | **Brand default** | Primary buttons, default semantic |
| **600** | Hover / emphasis | Hover states, darker icons |
| **700** | Pressed / text on light | Text accents, pressed buttons, prices |
| **800** | Deep accent | Dark mode accents, strong text |
| **900** | Darkest | Text on tinted backgrounds, dark UI |

## Joy Scale (`primary` / `joy`)

| Step | Hex | Role |
|------|-----|------|
| 50 | `#FFF7ED` | Page tint zones, joy wash |
| 100 | `#FFEDD5` | Promo background |
| 200 | `#FED7AA` | Badge background |
| 300 | `#FDBA74` | Illustration accent |
| 400 | `#FB923C` | Secondary CTA on dark |
| **500** | **`#F97316`** | **Primary CTA default** |
| **600** | **`#EA580C`** | **Hover** |
| **700** | **`#C2410C`** | **Pressed, price text** |
| 800 | `#9A3412` | Deep text accent |
| 900 | `#7C2D12` | Darkest joy |

## Trust Scale (`accent` / `trust`)

| Step | Hex | Role |
|------|-----|------|
| 50 | `#EFF6FF` | Info panel background |
| 100 | `#DBEAFE` | Selected nav tint |
| 200 | `#BFDBFE` | Border on trust surfaces |
| 300–400 | — | Charts, data viz secondary |
| **500** | **`#2563EB`** | **Links** |
| **600** | **`#1D4ED8`** | **Link hover** |
| **700** | **`#1E3A8A`** | **Brand navy headlines** |
| 800 | `#172554` | Deep navy text |
| 900 | `#0F172A` | Darkest trust |

*Print alternate navy: `#0F4C81` — Brand Guidelines §10*

## Neutral Scale

| Step | Hex | Role |
|------|-----|------|
| 50 | `#FAFAF8` | **Cloud** — page background |
| 100 | `#F5F5F3` | **Mist** — alt sections |
| 200 | `#E8E8E4` | **Borders** |
| 300–400 | — | Disabled borders, placeholders |
| 500 | `#6B6B6B` | **Ink muted** — secondary text |
| 600–800 | — | Dark UI chrome |
| 900 | `#1A1A1A` | **Ink** — primary text |

## Semantic Scales

| Brand | Primitive | 500 hex | Domain |
|-------|-----------|---------|--------|
| **Forest** | `success` | `#2D8F5F` | In stock, verified, complete |
| **Sunrise** | `warning` | `#E5A020` | Low stock, caution |
| **Ember** | `danger` | `#D94040` | Error, destructive, OOS |
| **Sky** | `info` | `#2188EB` | Tips, informational |
| **Wonder** | standalone | `#8B5CF6` | Collector premium |

Full 50–900 for semantic scales: `packages/config/tokens/colors.ts`

---

# 4. Semantic Colors

Semantic colors map **user meaning** to brand scales. Components use semantic names in logic; Tailwind uses brand names.

| Semantic | Brand token | Tailwind | Use |
|----------|-------------|----------|-----|
| **Primary** | `joy-500` | `bg-joy-500` | Main CTA |
| **Primary text** | `joy-700` | `text-joy-700` | Prices, warm headlines |
| **Secondary** | `trust-700` | `text-trust-700` | Editorial headlines |
| **Success** | `forest-500` | `text-forest-500` | In stock, order complete |
| **Warning** | `sunrise-500` | `text-sunrise-500` | Low stock, expiring cart |
| **Danger / Error** | `ember-500` | `text-ember-500` | Validation, payment fail |
| **Info** | `sky-500` | `text-sky-500` | Tips, neutral announcements |
| **Disabled** | `neutral-400` + `opacity-50` | Muted, non-interactive |
| **Focus** | `joy-500` ring | `ring-ring` | Keyboard focus |
| **Selection** | `trust-100` bg + `trust-700` text | Filter chips, selected row |
| **Visited** | `trust-700` at 80% opacity | Links in content blocks |

**Rule:** `ember` is **never** a marketing color. Red = real problems only.

---

# 5. Surface System

Surfaces create depth without clutter. Three elevation layers on a warm canvas.

> **Token reference:** [03_DESIGN_TOKENS.md Appendix A](./03_DESIGN_TOKENS.md#appendix-a-color-tokens-reference-only)

## Surface Tokens

| Surface | Hex (light) | Token | Tailwind |
|---------|-------------|-------|----------|
| **Canvas** | `#FAFAF8` | `surface-cloud` | `bg-surface-cloud` |
| **Card** | `#FFFFFF` | `surface-snow` | `bg-surface-snow` |
| **Section alt** | `#F5F5F3` | `surface-mist` | `bg-surface-mist` |
| **Text primary** | `#1A1A1A` | `surface-ink` | `text-surface-ink` |
| **Text muted** | `#6B6B6B` | `surface-ink-muted` | `text-surface-ink-muted` |
| **Glass** | `rgba(255,255,255,0.72)` | — | Header overlay + blur |

## By Component

| Component | Background | Border | Text |
|-----------|------------|--------|------|
| **Canvas** | `cloud` | — | — |
| **Cards** | `snow` | `border` | `ink` |
| **Dialogs** | `snow` | `border` | `ink` |
| **Dropdowns** | `snow` | `border` | `ink` |
| **Sidebar (admin)** | `mist` | `border` | `ink` |
| **Header** | `glass` + blur | `border/60` | `ink` |
| **Footer** | `mist` or `cloud` | top `border` | `ink-muted` |
| **Product cards** | `snow` | `border` or none + shadow | `product-name` + `joy-700` price |
| **Hero** | `cloud` or full-bleed image | none | `ink` on light; white on image |
| **Forms** | `snow` inputs on `cloud` | `input` border | `ink` |

**Rule:** Cards on `cloud` canvas. Never stack identical surfaces without border or shadow separation.

---

# 6. State Colors

States combine **color step + opacity + shadow** — not isolated hex values.

| State | Joy CTA | Trust link | Neutral button | Semantic |
|-------|---------|------------|----------------|----------|
| **Default** | `joy-500` | `trust-500` | `snow` bg, `border` | `forest-500` etc. |
| **Hover** | `joy-600` + `shadow-lift` | `trust-600` | `mist` bg | +10% saturation step |
| **Pressed** | `joy-700` + scale 0.98 | `trust-700` | `mist` darker | — |
| **Focused** | `ring` → `joy-500` | `ring` → `joy-500` | `ring-2` | Visible ring always |
| **Disabled** | 50% opacity | 50% opacity | `opacity-50` | No shadow |
| **Loading** | `joy-500` + skeleton | — | Skeleton on `mist` | Spinner `ink-muted` |
| **Selected** | — | `trust-100` bg | `mist` bg | `trust-700` text |
| **Active (nav)** | — | `trust-700` text | `ink` bold | Bottom border `joy-500` optional |

*Interactive defaults: [02_BRAND_GUIDELINES.md §10 — Interactive States](./02_BRAND_GUIDELINES.md#10-color-system)*

---

# 7. Dark Mode

**Status:** Scaffolded in `globals.css` — not production default.

## Design Intent

Dark mode is **station at night** — warm, not OLED black. Preserve joy warmth; avoid clinical cold grays.

| Light | Dark | Notes |
|-------|------|-------|
| `cloud` `#FAFAF8` | `#0F0F0F` | Background |
| `snow` `#FFFFFF` | `#1A1A1A` | Cards |
| `mist` `#F5F5F3` | `#141414` | Alt sections |
| `ink` `#1A1A1A` | `#F5F5F5` | Text |
| `joy-500` | Lighter joy step | Maintain CTA visibility |

## Mapping Principles

| Element | Rule |
|---------|------|
| Background | Never `#000000` pure black |
| Cards | +1 elevation vs canvas |
| Borders | Lighter than background, not white |
| Typography | `ink` flips to light gray |
| States | Increase luminance on joy for contrast |
| Images | No automatic dim — use scrim if needed |

## Accessibility in Dark Mode

- Re-run contrast pairs when dark ships
- Focus ring must exceed 3:1 against dark surfaces
- Semantic colors may need `-400` steps for text on dark

---

# 8. Future Themes

Festival and campaign themes **accent the frame** — they do not replace the brand palette.

## Design Principles

| Principle | Rule |
|-----------|------|
| **Brand core immutable** | Joy orange + trust navy always present |
| **Accent swap only** | Temporary spark/wonder intensification |
| **Neutral base unchanged** | Cloud/snow/mist stay warm |
| **Time-boxed** | Auto-revert post-campaign |
| **Accessibility re-check** | Festival overlays must pass AA |

## Campaign Direction (Illustrative)

| Campaign | Accent approach | Avoid |
|----------|-----------------|-------|
| **Diwali** | Warm gold spark + subtle `joy-100` wash | Rainbow diyas on every button |
| **Christmas** | Forest green accents on badges only | Red/green everywhere |
| **New Year** | Wonder violet on hero eyebrow only | Fireworks animation on UI |
| **Children's Day** | Joy orange slightly brighter on CTA | Cartoon fonts / bubble colors |

## Implementation Path (Future)

- Theme tokens as CSS variable overrides on `:root[data-theme="diwali"]`
- No forked component CSS
- Marketing banners may be more expressive than app chrome

---

# 9. Accessibility

## WCAG Targets

| Level | Target | Khilona Junction |
|-------|--------|------------------|
| **AA** | Minimum ship standard | Enforced |
| **AAA** | Aspirational for body text | Where feasible, not blocking |

## Contrast Ratios

| Pair | Ratio required | Verified |
|------|----------------|----------|
| `surface-ink` on `surface-cloud` | ≥ 4.5:1 | ✅ ~12:1 |
| White on `joy-700` (buttons) | ≥ 4.5:1 | ✅ `contrast.test.ts` |
| `trust-600` on `cloud` (large text) | ≥ 3:1 | ✅ |
| `ink-muted` on `snow` | ≥ 4.5:1 | Manual review |
| `spark-500` body text on white | Often fails | **Do not use** |

## Color Blindness

| Scenario | Mitigation |
|----------|------------|
| Red/green stock status | Icon + text label ("In stock" / "Out of stock") |
| Error vs success | Shape + position + copy, not color alone |
| Joy vs spark (orange vs gold) | Different luminance; don't use both on same micro-element |
| Links in body | Underline on hover minimum; weight change |

## Focus Indicators

| Property | Value |
|----------|-------|
| Color | `joy-500` via `--ring` |
| Width | 2px |
| Style | `ring` or `shadow-glow-joy` |
| Offset | 2px on light backgrounds |

**Never** `outline-none` without replacement.

## Never Rely on Color Alone

Every color semantic requires a **secondary signal**:

| State | Color + |
|-------|---------|
| Error | Alert icon + message |
| Success | Check icon + message |
| Low stock | Warning icon + "Only 2 left" |
| Selected filter | Background + checkmark + bold text |
| Sale | Badge shape + "% off" text |

---

# 10. Token Mapping

> **Do not redefine token files here.** See [03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md).

## Primitive → Brand Alias

| Primitive (`colors.ts`) | Brand alias (`brand-colors.ts`) | Tailwind prefix |
|-------------------------|--------------------------------|-----------------|
| `primary` | `joy` | `joy-` |
| `accent` | `trust` | `trust-` |
| `success` | `forest` | `forest-` |
| `warning` | `sunrise` / `spark` | `sunrise-` / `spark-` |
| `danger` | `ember` | `ember-` |
| `info` | `sky` | `sky-` |
| — | `wonder` | `wonder-` |
| `neutral` | surfaces | `surface-`, `neutral-` |

## Semantic → CSS Variable

| Semantic | CSS variable |
|----------|--------------|
| Page bg | `--surface-cloud` |
| Card bg | `--surface-snow` |
| Primary CTA | `--color-joy-500` |
| Focus | `--ring` → `--color-joy-500` |
| Border | `--border` |
| shadcn `primary` | `--color-joy-700` (deprecated alias) |

## Test Enforcement

`packages/config/tokens/contrast.test.ts` — run on every color token change.

---

# 11. CSS Variable Strategy

## Naming Convention

| Pattern | Example | Contents |
|---------|---------|----------|
| `--color-{brand}-{step}` | `--color-joy-500` | HSL components only |
| `--surface-{name}` | `--surface-cloud` | HSL components |
| `--border`, `--input` | — | HSL neutral border |
| `--ring` | — | References joy focus |
| `--shadow-{name}` | `--shadow-lift` | Full box-shadow value |

## HSL Rationale

Variables store **HSL without wrapper** so Tailwind can apply alpha:

```text
--color-joy-500: 25 95% 53%;
         ↓
hsl(var(--color-joy-500) / 0.5)
```

## Light / Dark

| Scope | Selector |
|-------|----------|
| Light (production) | `:root` |
| Dark (future) | `.dark` |

## Deprecation

shadcn generic names (`--primary`, `--muted`) exist for `@repo/ui` primitives. New storefront code uses **brand names** (`joy`, `surface-cloud`).

---

# 12. Tailwind Mapping

## Philosophy

Tailwind is a **delivery layer**, not a second source of truth. All values flow:

```text
colors.ts → globals.css variables → tailwind.config.ts → utility classes
```

## Color Utilities

| Need | Utility | Not |
|------|---------|-----|
| Primary button | `bg-joy-500 hover:bg-joy-600` | `bg-orange-500` |
| Page background | `bg-surface-cloud` | `bg-gray-50` |
| Muted caption | `text-surface-ink-muted` | `text-gray-500` |
| Link | `text-trust-500 hover:text-trust-600` | `text-blue-500` |
| Price | `text-joy-700` | `text-orange-600` |
| Error | `text-ember-500` | `text-red-500` |

## Surface Utilities

`surface-{cloud|snow|mist|ink|ink-muted}` — prefer over raw `neutral-*` in product UI.

## Opacity Modifiers

Use Tailwind alpha syntax on brand tokens: `bg-surface-ink/50` for overlays, `border-border/60` for glass headers.

## Config Location

`packages/config/tailwind/tailwind.config.ts` — imported by `apps/web` and `apps/admin`.

---

# 13. Usage Examples

## Buttons

| Variant | Background | Text | Border |
|---------|------------|------|--------|
| Primary | `joy-500` → `joy-600` hover | white | none |
| Secondary | `snow` | `trust-700` | `border` |
| Ghost | transparent | `ink` | none |
| Destructive | `ember-500` | white | none |
| Disabled | any at 50% opacity | muted | none |

## Cards

| Type | Surface | Shadow | Border |
|------|---------|--------|--------|
| Product card | `snow` | `soft` → `lift` hover | optional `border` |
| Category tile | `snow` or image | `soft` | — |
| Feature panel | `mist` | none | — |

## Forms

| Element | Treatment |
|---------|-----------|
| Input bg | `snow` |
| Input border | `border` → `joy-500` on focus |
| Label | `ink` |
| Error text | `ember-500` + icon |
| Success | `forest-500` + icon |

## Badges

| Badge | Colors |
|-------|--------|
| New | `sunrise-100` bg + `sunrise-700` text |
| Sale | `spark` / sunrise — one per card |
| Exclusive | `wonder-100` bg + `wonder-700` text |
| In stock | `forest-100` bg + `forest-700` text |

## Alerts

| Type | Background | Border | Icon |
|------|------------|--------|------|
| Info | `trust-50` | `trust-200` | sky/trust |
| Success | `forest-50` | `forest-200` | forest |
| Warning | `sunrise-50` | `sunrise-200` | sunrise |
| Error | `ember-50` | `ember-200` | ember |

## Tables (Admin)

| Row | `snow` / `mist` zebra |
| Header | `ink-muted` text, `mist` bg |
| Selected | `trust-50` bg |

## Charts (Future)

| Series | Colors |
|--------|--------|
| Primary metric | `trust-500` |
| Secondary | `joy-400` |
| Comparison | `neutral-400` |
| Positive delta | `forest-500` |
| Negative delta | `ember-500` |

Max **5 series** — avoid rainbow.

## Hero

| Element | Color |
|---------|-------|
| Background | `cloud` or full-bleed image |
| Headline | `ink` or white on image with scrim |
| CTA | `joy-500` |
| Trust line | `ink-muted` or white/80% |

## Product Cards

| Element | Color |
|---------|-------|
| Card | `snow` |
| Title | `ink` |
| Price | `joy-700` |
| Compare price | `ink-muted` strikethrough |
| Badge | semantic badge colors — max one |

## Checkout

| Element | Color |
|---------|-------|
| Background | `cloud` |
| Summary card | `snow` + `border` |
| Total | `joy-700` large price |
| Pay CTA | `joy-500` full width |
| Errors | `ember` — specific, not generic red flash |

**Checkout is calm** — no promo spark colors unless applied coupon.

## Admin / Seller Panel

| Element | Color |
|---------|-------|
| Canvas | `cloud` |
| Sidebar | `mist` |
| Active nav | `trust-700` or `joy-700` left border |
| Destructive actions | `ember` — confirm dialog required |

---

# 14. Anti-Patterns

| Anti-pattern | Why it fails | Instead |
|--------------|--------------|---------|
| **Too many colors per screen** | Carnival, not premium | 80/15/5 rule |
| **Rainbow UI** | Marketplace chaos | Neutrals + one accent |
| **Low contrast muted text** | Fails AA, feels evasive | Verify `ink-muted` pairs |
| **Red for branding** | Fake urgency, trust erosion | `joy` for CTA; `ember` for errors only |
| **Random gradients** | Dated, competes with products | Flat surfaces + photography |
| **Orange backgrounds** | Overwhelming warmth | `joy-50` wash max |
| **Blue-gray neutrals** | Cold, clinical | Warm `cloud`/`mist` |
| **Color-only stock status** | Accessibility fail | Icon + label |
| **Hardcoded hex in components** | Drift from system | Tailwind tokens |
| **Category rainbow borders** | Visual noise | Subtle `mist` tints at most |
| **Fake sale red countdown** | Brand Guidelines violation | Honest `sunrise` badge |

---

# 15. Governance

## Adding New Colors

| Step | Action |
|------|--------|
| 1 | Prove existing scales cannot serve the need |
| 2 | Brand approval if customer-facing |
| 3 | Add to `colors.ts` + `brand-colors.ts` if approved |
| 4 | Mirror in `globals.css` HSL variables |
| 5 | Extend `contrast.test.ts` |
| 6 | Update Brand Guidelines §10 if brand-level |
| 7 | Update this document |

## When NOT to Add Colors

- One campaign page wants a "special purple" → use `wonder` or temporary CSS variable scope
- Chart needs 12 series → aggregate data, don't add 12 hex values
- Developer preference → use existing scale step

## Deprecation

1. Mark deprecated in Brand Guidelines + this doc
2. Specify replacement (`primary` → `joy`)
3. Migrate consumers via PR
4. Remove after zero references

## Versioning

| Version | Trigger |
|---------|---------|
| Major | Primary/secondary hue change |
| Minor | New semantic role, dark mode launch |
| Patch | Step adjustment within scale |

## Approval Process

| Change | Approvers |
|--------|-----------|
| Scale step tweak | Design system lead |
| New brand color | Brand + design system + accessibility review |
| Festival theme | Marketing + design system |
| Admin-only color | Design system lead |

## PR Checklist

| # | Question |
|---|----------|
| 1 | Uses brand token names? |
| 2 | Passes contrast tests? |
| 3 | Color + non-color indicator for states? |
| 4 | Respects 80/15/5 ratio? |
| 5 | Brand Guidelines still accurate? |
| 6 | No hardcoded hex in `apps/`? |

---

## Appendix: Quick Reference

```text
Primary:    joy-500  #F97316  →  hover joy-600  →  pressed joy-700
Trust:      trust-700 #1E3A8A  ·  links trust-500
Canvas:     surface-cloud #FAFAF8
Card:       surface-snow #FFFFFF
Text:       surface-ink #1A1A1A  ·  muted ink-muted #6B6B6B
Border:     neutral-200 #E8E8E4
Success:    forest-500  ·  Warning: sunrise-500  ·  Error: ember-500
Focus:      ring → joy-500
Ratio:      80% neutral · 15% ink/navy · 5% joy/spark
```

**Code:** `packages/config/tokens/` · **CSS:** `packages/ui/src/globals.css` · **Tests:** `contrast.test.ts`

---

*Khilona Junction Color System v1.0 — extends [02_BRAND_GUIDELINES.md](./02_BRAND_GUIDELINES.md) and [03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md)*
