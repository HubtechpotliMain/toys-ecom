# Khilona Junction — Design Tokens

**Engineering Foundation of the Design System**

*Version 1.0 · Token Architecture Specification*

---

## Document Authority

| Document | Role |
|----------|------|
| **[VISION.md](./VISION.md)** | Strategic north star — decision hierarchy, performance, accessibility goals |
| **[02_BRAND_GUIDELINES.md](./02_BRAND_GUIDELINES.md)** | Brand identity — color strategy, typography roles, motion language, spacing philosophy |
| **[03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md)** | Token architecture — *how values are structured, named, distributed, and governed* |
| **[04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md)** | Complete typography system — scale, hierarchy, responsive behaviour |
| **[05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md)** | Complete color architecture — scales, surfaces, states, themes |
| **[06_LOGO_GUIDELINES.md](./06_LOGO_GUIDELINES.md)** | Complete logo system — variants, usage, governance |
| **[07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md)** | Complete mascot system — expressions, poses, animation |
| **[08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md)** | Complete motion system — choreography, tokens, governance |
| **[09_ILLUSTRATION_SYSTEM.md](./09_ILLUSTRATION_SYSTEM.md)** | Illustration language, assets, export standards |
| **[10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md)** | Photography, CDN, responsive images, SEO |
| **[11_COMPONENT_LIBRARY.md](./11_COMPONENT_LIBRARY.md)** | Component inventory — `@repo/ui` + storefront |
| **[12_FIGMA_SYSTEM.md](./12_FIGMA_SYSTEM.md)** | Figma workspace, variables, handoff |
| **[13_ICON_SYSTEM.md](./13_ICON_SYSTEM.md)** | Lucide + railway icon standards |
| **[14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md)** | Layout tokens usage — grid, containers, section rhythm |
| **[15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md)** | Breakpoint behaviour — references token breakpoints |
| **[16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md)** | Contrast, focus, touch — token enforcement |
| **[17_STOREFRONT_BLUEPRINT.md](./17_STOREFRONT_BLUEPRINT.md)** | Storefront page architecture — what each route requires |
| **[18_ADMIN_BLUEPRINT.md](./18_ADMIN_BLUEPRINT.md)** | Admin module architecture — ops counterpart |

**Rules:**

1. If this document conflicts with **VISION.md**, VISION wins.
2. **Color meaning, brand names, and usage strategy** live in Brand Guidelines — this document defines the **technical token layer** only. Do not redefine branding here.
3. **Hex values and brand rationale** → [02_BRAND_GUIDELINES.md §10](./02_BRAND_GUIDELINES.md#10-color-system) · extended in [05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md).
4. **Typography roles and font families** → [02_BRAND_GUIDELINES.md §11](./02_BRAND_GUIDELINES.md#11-typography) · extended in [04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md).

**Audience:** Frontend engineers, designers, Cursor AI agents, future developers.

**Code source of truth:** `packages/config/tokens/` · Runtime CSS variables: `packages/ui/src/globals.css` · Tailwind bridge: `packages/config/tailwind/tailwind.config.ts`

---

# 1. Philosophy

## Why Design Tokens Exist

Design tokens are the **lowest-level design decisions expressed as data**. They translate brand intent into values that code can consume consistently across web, admin, email templates, and future surfaces (mobile app, packaging specs).

Without tokens, every engineer invents spacing, color, and motion independently. The result is visual drift — the opposite of a premium, unified product described in [VISION.md §18](./VISION.md#18-ui-philosophy).

## Benefits

| Benefit | What it means for Khilona Junction |
|---------|-----------------------------------|
| **Single source of truth** | One change in `@repo/config` propagates to storefront, admin, and Tailwind utilities |
| **Scalability** | New pages and features compose from existing values — no one-off `margin: 23px` |
| **Maintainability** | Rebrand or palette refinement updates tokens, not hundreds of components |
| **Consistency** | Homepage, PDP, checkout, and admin share the same rhythm and elevation language |
| **Cross-functional alignment** | Designers reference token names; engineers import the same names; AI agents read one spec |
| **Testability** | Contrast and accessibility rules can be enforced at the token layer (`contrast.test.ts`) |

## Design Principle

> Tokens describe **structure**. Brand Guidelines describe **meaning**.

A token named `joy-600` is an engineering primitive. *When* to use it for hover states is defined in Brand Guidelines and component specs — not re-derived in every PR.

## Relationship to Performance

[VISION.md §34](./VISION.md#34-performance-philosophy--budget) and [02_BRAND_GUIDELINES.md §31](./02_BRAND_GUIDELINES.md#31-performance-as-brand) treat performance as brand. Tokens support this by:

- Enabling utility-class composition (no runtime style calculation)
- Keeping CSS variable lookups cheap at paint time
- Avoiding duplicate theme definitions across apps

---

# 2. Token Architecture

Khilona Junction uses a **three-tier token model** with additional specialized layers for motion, layout, and accessibility.

```
┌─────────────────────────────────────────────────────────┐
│  PRIMITIVE TOKENS                                       │
│  Raw scales: spacing steps, color steps, duration ms    │
│  packages/config/tokens/{spacing,colors,motion,...}.ts  │
└──────────────────────────┬──────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────┐
│  SEMANTIC TOKENS                                        │
│  Intent-based aliases: surface-cloud, primary, border   │
│  brand-colors, brand-surfaces, brand-semantics, globals │
└──────────────────────────┬──────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────┐
│  COMPONENT TOKENS                                       │
│  Role-specific: text-product-name, rounded-card, p-comfort│
│  typography.ts roles, globals.css utilities, Tailwind   │
└─────────────────────────────────────────────────────────┘
```

## Primitive Tokens

Raw, context-free values. Named by **scale + step**, not by usage.

| Category | File | Example |
|----------|------|---------|
| Color scales | `colors.ts` | `primary[500]`, `neutral[200]` |
| Spacing | `spacing.ts` | `spacing[4]` → `1rem` |
| Radius | `radius.ts` | `radius.button` → `0.5rem` |
| Shadow | `shadows.ts` | `shadows.md` |
| Motion | `motion.ts` | `duration.fast` → `150ms` |
| Opacity | `opacity.ts` | `opacity[40]` |
| Blur | `blur.ts` | `blur.glass` |
| Z-index | `z-index.ts` | `zIndex.modal` |
| Breakpoints | `breakpoints.ts` | `screens.lg` |

**Rule:** Primitives never encode UI role in the name (`spacing-16`, not `card-padding`).

## Semantic Tokens

Map primitives to **purpose**. These are what components and themes should prefer.

| Category | File / Location | Example |
|----------|-----------------|---------|
| Brand color aliases | `brand-colors.ts` | `joy` → `primary` scale |
| Surfaces | `brand-surfaces.ts` | `surfaces.light.cloud` |
| Semantic spacing | `brand-spacing.ts` | `comfort`, `breathe`, `hero` |
| Semantic shadows | `brand-shadows.ts` | `soft`, `lift`, `floating` |
| Semantic motion | `brand-motion.ts` | `swift`, `delight`, `gentle` |
| Theme semantics | `globals.css` | `--background`, `--primary`, `--border` |
| shadcn aliases | `brand-semantics.ts` | `shadcnAliases.primary` |

## Component Tokens

Pre-composed values for **specific UI roles**. Reduce decision fatigue in product code.

| Token | Layer | Use |
|-------|-------|-----|
| `text-product-name` | Typography role | Product card title |
| `text-price` | Typography + color | PDP / card price |
| `text-section-title` | Typography | Homepage section headings |
| `rounded-button` | Radius | Buttons, inputs |
| `rounded-friendly` / `rounded-card` | Radius | Cards, tiles |
| `p-comfort` | Spacing | Card interior padding |
| `gap-breathe` | Spacing | Section internal gaps |
| `shadow-soft` / `shadow-lift` | Shadow | Card rest / hover |

Component tokens live in `typography.ts`, `globals.css` utilities, and Tailwind theme extensions.

## State Tokens

Interactive states are expressed by **combining** primitives — not separate hex values.

| State | Token composition | Brand reference |
|-------|-------------------|-----------------|
| **Default** | `joy-500` / `bg-primary` | [Brand Guidelines §10](./02_BRAND_GUIDELINES.md#10-color-system) |
| **Hover** | `joy-600` + `shadow-lift` | Interactive states table |
| **Pressed** | `joy-700` + `scale(0.98)` | Interactive states table |
| **Focus** | `ring` → `--color-joy-500` | Focus ring |
| **Disabled** | `opacity-disabled` (0.5) | State tokens |
| **Error** | `ember-500` / `destructive` | Semantic colors |

State tokens are **behavioural contracts**. Components implement them via Tailwind variants (`hover:`, `focus-visible:`, `disabled:`).

## Motion Tokens

Two parallel systems serve different consumers:

| System | File | Format | Consumer |
|--------|------|--------|----------|
| CSS transitions | `motion.ts` | `duration`, `easing` strings | CSS, Tailwind `transition-*` |
| Brand motion names | `brand-motion.ts` | `swift: 150` (ms) | Documentation, Framer |
| Framer presets | `motion.ts` | `framerPresets` objects | React animation |

Brand motion names (`swift`, `delight`, `gentle`) align with [02_BRAND_GUIDELINES.md §18](./02_BRAND_GUIDELINES.md#18-motion-language).

## Layout Tokens

| Token group | Source | Purpose |
|-------------|--------|---------|
| Container widths | `breakpoints.ts` → `containers` | `max-w` per breakpoint |
| Grid | `breakpoints.ts` → `grid` | 12-column system |
| Section spacing | `brand-spacing.hero` + responsive `py-*` | Vertical rhythm |
| Page margins | `container.padding` in Tailwind | Horizontal inset |

---

# 3. Naming Convention

## General Rules

| Rule | Example | Anti-pattern |
|------|---------|--------------|
| **kebab-case** for CSS variables | `--color-joy-500` | `--colorJoy500` |
| **camelCase** for TypeScript exports | `brandSpacing` | `brand-spacing` (export name) |
| **Scale + step** for primitives | `joy-700`, `spacing-6` | `button-orange` |
| **Semantic names** for intent | `surface-cloud`, `comfort` | `light-gray-bg` |
| **Role names** for components | `text-product-name` | `small-bold-text` |
| **Brand vocabulary** for marketing-facing aliases | `joy`, `trust`, `forest` | `orange`, `navy` (in TS — OK in comments only) |

## Prefix Patterns

| Prefix | Meaning | Example |
|--------|---------|---------|
| `--color-{brand}-{step}` | Brand color scale (HSL components) | `--color-joy-500` |
| `--surface-{name}` | Background / text surfaces | `--surface-cloud` |
| `--radius-{role}` | Border radius role | `--radius-button` |
| `--shadow-{name}` | Box shadow role | `--shadow-lift` |
| `text-{role}` | Typography component role | `text-section-title` |

## Tailwind Class Mapping

| Token type | Tailwind pattern |
|------------|------------------|
| Brand color | `bg-joy-500`, `text-trust-700` |
| Surface | `bg-surface-cloud`, `text-surface-ink-muted` |
| Spacing | `p-6`, `p-comfort`, `gap-breathe` |
| Radius | `rounded-button`, `rounded-friendly` |
| Shadow | `shadow-soft`, `shadow-lift` |
| Z-index | `z-modal`, `z-dropdown` |

## Deprecation Policy

| Status | Pattern | Action |
|--------|---------|--------|
| **Preferred** | Brand names (`joy`, `surface-cloud`) | Use in all new code |
| **Deprecated** | shadcn generic (`primary`, `muted`, `card`) | Allowed for shadcn/ui primitives only |
| **Forbidden** | Hardcoded hex in components | Replace with token |

---

# 4. Spacing Tokens

*Philosophy: [02_BRAND_GUIDELINES.md §12](./02_BRAND_GUIDELINES.md#12-spacing-system)*

## 4px Grid

All spacing is a **multiple of 4px** (`0.25rem` at default 16px root). This creates visual rhythm across cards, forms, and sections.

**Source:** `packages/config/tokens/spacing.ts`

## Spacing Scale

| Token | rem | px | Typical use |
|-------|-----|-----|-------------|
| `0` | 0 | 0 | Reset |
| `1` | 0.25rem | 4 | Tight icon gap |
| `2` | 0.5rem | 8 | Inline icon + label |
| `3` | 0.75rem | 12 | Compact padding |
| `4` | 1rem | 16 | Default padding, form field gap |
| `5` | 1.25rem | 20 | Medium gap |
| `6` | 1.5rem | 24 | Card padding |
| `8` | 2rem | 32 | Component gap |
| `10` | 2.5rem | 40 | Sub-section gap |
| `12` | 3rem | 48 | Large gap |
| `14` | 3.5rem | 56 | — |
| `16` | 4rem | 64 | Section padding |
| `20` | 5rem | 80 | — |
| `24` | 6rem | 96 | Hero vertical rhythm |
| `32` | 8rem | 128 | Marketing hero |

**Tailwind:** `p-4`, `m-6`, `gap-8`, etc.

## Semantic Spacing

| Token | Value | px | Use |
|-------|-------|-----|-----|
| `comfort` | `1.5rem` | 24 | Card interior (`p-comfort`) |
| `breathe` | `2rem` | 32 | Between sibling components (`gap-breathe`) |
| `hero` | `4rem` | 64 | Section vertical padding baseline |

**Source:** `packages/config/tokens/brand-spacing.ts`

## Container Widths

| Breakpoint | Container max | Tailwind |
|------------|---------------|----------|
| `sm` | 640px | `container` at sm+ |
| `md` | 768px | |
| `lg` | 1024px | |
| `xl` | 1280px | |
| `2xl` | **1400px** | Primary storefront max (`max-w-7xl` equivalent) |

**Source:** `packages/config/tokens/breakpoints.ts` → `containers`

**Default horizontal padding:** `1rem` (`px-4`) via Tailwind `container` config.

## Section Spacing

| Context | Mobile | Desktop | Classes |
|---------|--------|---------|---------|
| Standard section | `py-16` (64px) | `py-24` (96px) | Brand Guidelines §12 |
| Between sections | `gap-breathe` (32px) | `gap-6` / `gap-8` | Grid layouts |
| Page top offset (below header) | `pt-4` – `pt-8` | Context-dependent | Account for sticky header |

## Card Padding

| Card type | Padding token | Class |
|-----------|---------------|-------|
| Compact tile | `4` (16px) | `p-4` |
| Standard card | `comfort` (24px) | `p-comfort` or `p-6` |
| Feature card | `6`–`8` | `p-6` / `p-8` |

## Form Spacing

| Element | Token | Class |
|---------|-------|-------|
| Between fields | `4` (16px) | `space-y-4` |
| Label to input | `2` (8px) | `space-y-2` |
| Field group sections | `8` (32px) | `space-y-8` |
| Input internal padding | `3`–`4` | `px-3 py-2` / `px-4` |

**Rule:** Form inputs use **16px minimum font size** on mobile to prevent iOS zoom — see Brand Guidelines §11.

## Hero Spacing

| Element | Token | Notes |
|---------|-------|-------|
| Section vertical | `hero` (64px) minimum | Increase to `py-24` on desktop |
| Headline to CTA | `6`–`8` | Max 4 visual objects in hero — Brand Guidelines §29 |
| CTA to trust line | `4` | Single secondary line only |

---

# 5. Radius Tokens

*Philosophy: [02_BRAND_GUIDELINES.md §13](./02_BRAND_GUIDELINES.md#13-border-radius)*

**Source:** `packages/config/tokens/radius.ts` · CSS: `--radius-button`, `--radius-friendly`

## Scale

| Token | Value | px | Tailwind |
|-------|-------|-----|----------|
| `none` | 0 | 0 | `rounded-none` |
| `sm` | 0.25rem | 4 | `rounded-sm` |
| `button` / `md` | 0.5rem | 8 | `rounded-button` |
| `card` / `lg` / `friendly` | 0.75rem | 12 | `rounded-card`, `rounded-friendly` |
| `xl` | 1rem | 16 | `rounded-xl` |
| `2xl` | 1.25rem | 20 | `rounded-2xl` |
| `full` | 9999px | — | `rounded-full` |

## Component Assignment

| Component | Token | Rationale |
|-----------|-------|-----------|
| **Buttons** | `button` (8px) | Tactile, not pill-shaped |
| **Inputs** | `button` (8px) | Visual alignment with buttons |
| **Cards** | `card` / `friendly` (12px) | Soft premium feel |
| **Images** | `lg` (12px) | Consistent with cards; never circle for product shots |
| **Dialogs** | `xl` (16px) | Clear separation from page content |
| **Hero panels** | `2xl` (20px) | Editorial feature areas |
| **Chips / badges** | `sm` (4px) or `full` | Small elements only |
| **Avatars** | `full` | Circular by exception |

**Never:** `0px` radius on interactive elements. **Never:** `full` radius on large cards.

---

# 6. Shadow Tokens

*Philosophy: [02_BRAND_GUIDELINES.md §14](./02_BRAND_GUIDELINES.md#14-shadow-system)*

Shadows use **warm neutral ink** (`rgba(26, 26, 26, …)`) — never colored glow except focus rings.

## Brand Shadows (Preferred)

| Token | Role | CSS variable | Tailwind |
|-------|------|--------------|----------|
| `soft` | Resting elevation | `--shadow-soft` | `shadow-soft` |
| `lift` | Hover / raised | `--shadow-lift` | `shadow-lift` |
| `floating` | Modal / drawer | `--shadow-floating` | `shadow-floating` |
| `glow-joy` | Focus ring glow | — | `shadow-glow-joy` |

**Source:** `packages/config/tokens/brand-shadows.ts`, `packages/ui/src/globals.css`

## Primitive Shadow Scale

| Token | Maps to elevation | Use |
|-------|-------------------|-----|
| `sm` | 1 | Minimal depth |
| `DEFAULT` | 2 | Standard card |
| `md` | 3 | Raised panels |
| `lg` | 4 | Prominent overlays |
| `xl` | 5 | Maximum depth |

**Source:** `packages/config/tokens/shadows.ts`

## Context Assignment

| Context | Shadow token | Notes |
|---------|--------------|-------|
| **Rest** | `soft` | Product cards, category tiles at rest |
| **Hover** | `lift` | Card hover; combine with `transition-shadow` |
| **Floating** | `floating` | Modals, cart drawer, popovers |
| **Modal** | `floating` | Overlay + floating panel |
| **Dropdown** | `lift` | Menu panels below triggers |
| **Glass** | None / minimal | `backdrop-blur` + border — see §9 Blur |

**Hero images:** No shadow or minimal — photography provides depth.

---

# 7. Elevation System

Elevation is a **semantic layer** over shadow primitives. Use elevation levels to communicate z-axis hierarchy consistently.

| Level | Shadow token | Visual weight | Usage |
|-------|--------------|---------------|-------|
| **0** | `none` | Flat | Page background, inline content |
| **1** | `sm` / `soft` | Hairline lift | Resting cards, inputs |
| **2** | `DEFAULT` | Standard | Active cards, sticky subheaders |
| **3** | `md` / `lift` | Raised | Hover state, dropdowns |
| **4** | `lg` / `floating` | Floating | Modals, drawers |
| **5** | `xl` | Maximum | Rare — full-screen overlays |

**Source:** `packages/config/tokens/shadows.ts` → `elevation`

**Rule:** Increase elevation by **one level** on hover, not three. Premium UI is calm.

---

# 8. Opacity Tokens

**Source:** `packages/config/tokens/opacity.ts`

| Token | Value | Use |
|-------|-------|-----|
| `0` | 0 | Hidden |
| `5` | 0.05 | Subtle washes |
| `10` | 0.1 | Hover overlays |
| `20` | 0.2 | Disabled backgrounds |
| `40` | 0.4 | Strong disabled state |
| `60` | 0.6 | Secondary overlay content |
| `80` | 0.8 | Near-opaque overlays |
| `100` | 1 | Full opacity |
| `disabled` | 0.5 | Disabled interactive elements |
| `overlay` | 0.5 | Modal backdrop scrim |
| `glass` | 0.72 | Glass header / panel fill |

## Usage Rules

| Context | Token | Class pattern |
|---------|-------|---------------|
| Disabled button | `disabled` | `disabled:opacity-50` or `opacity-disabled` |
| Modal backdrop | `overlay` | `bg-surface-ink/50` |
| Glass header | `glass` | Combined with blur — see §9 |
| Image loading placeholder | `60` | Skeleton / shimmer overlays |

---

# 9. Blur Tokens

**Source:** `packages/config/tokens/blur.ts`

| Token | Value | Use |
|-------|-------|-----|
| `none` | 0 | Default |
| `sm` | 4px | Subtle frost |
| `DEFAULT` | 8px | Light blur |
| `md` | 12px | Standard glass |
| `lg` | 16px | Heavy frost |
| `xl` | 24px | Full background obscuring |
| `glass` | 12px | **Glass header** — paired with `opacity-glass` |

## Glass Composition

Glass surfaces combine three tokens:

| Layer | Token | Purpose |
|-------|-------|---------|
| Fill | `opacity.glass` (0.72) | Semi-transparent background |
| Blur | `blur.glass` (12px) | `backdrop-blur-md` |
| Border | `--border` | 1px subtle edge definition |

**Reference:** Brand Guidelines §14 — glass header uses blur + border, not heavy shadow.

---

# 10. Border Tokens

Borders are defined through **semantic surface tokens**, not a standalone primitive file.

## Width

| Width | Value | Use |
|-------|-------|-----|
| Default | `1px` | Cards, inputs, dividers |
| Thick | `2px` | Focus rings, active states |
| None | `0` | Hero sections, full-bleed media |

## Color

| Token | Light mode | Dark mode | CSS variable |
|-------|------------|-----------|--------------|
| Default border | `neutral-200` (`#E8E8E4`) | `#2A2A2A` | `--border` |
| Input border | Same as default | Same | `--input` |
| Divider | `border` at reduced opacity | — | `border-border/60` |

**Source:** `colors.ts` → `semanticLight.border` · `brand-surfaces.ts` · `globals.css`

## Component Assignment

| Component | Border treatment |
|-----------|------------------|
| Cards | `border border-border` |
| Inputs | `border border-input` |
| Glass header | `border-b border-border/60` |
| Track divider (railway) | `border-t border-border` — Brand Guidelines §21 |
| Focus | `ring-2 ring-ring` — not border color change alone |

---

# 11. Motion Tokens

*Philosophy: [02_BRAND_GUIDELINES.md §18](./02_BRAND_GUIDELINES.md#18-motion-language)*

## Duration

| Token | ms | Brand name | Use |
|-------|-----|------------|-----|
| `instant` | 0 | — | Reduced-motion fallback |
| `fast` / `swift` | 150 | Swift | Hover, press, toggle |
| `normal` / `delight` | 250 | Delight | Menu open, card entrance, drawer |
| `slow` / `gentle` | 400 | Gentle | Section reveal |
| `slower` | 600 | — | Full-page transitions (rare) |

**Sources:** `motion.ts` → `duration` · `brand-motion.ts` → `brandMotion`

## Delay

| Pattern | Value | Use |
|---------|-------|-----|
| Stagger children | 50ms | `framerPresets.stagger` |
| Tooltip show | 300ms | Prevent accidental flash |
| Toast auto-dismiss | 4000ms | Not a CSS token — component config |

**Rule:** Delays are sparing. Premium UI feels immediate.

## Easing

| Token | Curve | Use |
|-------|-------|-----|
| `default` / `inOut` | `cubic-bezier(0.4, 0, 0.2, 1)` | Standard transitions |
| `in` | `cubic-bezier(0.4, 0, 1, 1)` | Exit animations |
| `out` | `cubic-bezier(0, 0, 0.2, 1)` | Enter animations |
| `spring` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Success moments only — bounded |

**Source:** `motion.ts` → `easing` · `brand-motion.ts` → `brandEasing`

## Spring (Framer)

| Preset | Properties | Use |
|--------|------------|-----|
| `fadeIn` | opacity 0→1, 250ms | Page mount |
| `slideUp` | opacity + y:12→0, 300ms | Card grid entrance |
| `stagger` | 50ms between children | List reveals |

**Source:** `motion.ts` → `framerPresets`

## Reduced Motion

`globals.css` applies `@media (prefers-reduced-motion: reduce)` — all animations and transitions collapse to `0.01ms`. **Never override this** in component CSS.

---

# 12. Z-Index Tokens

**Source:** `packages/config/tokens/z-index.ts`

| Token | Value | Layer | Usage |
|-------|-------|-------|-------|
| `hide` | -1 | Hidden | Off-screen prep |
| `base` | 0 | Document | Default stacking |
| `docked` | 10 | Local | Card overlays, badges |
| `dropdown` | 1000 | Overlay | Select menus, autocomplete |
| `sticky` | 1100 | Navigation | Sticky header, subnav |
| `banner` | 1200 | Promo | Announcement bar above content |
| `overlay` | 1300 | Scrim | Modal backdrop |
| `modal` | 1400 | Dialog | Modal content |
| `popover` | 1500 | Popover | Floating panels |
| `toast` | 1600 | Feedback | Toast notifications |
| `tooltip` | 1700 | Top | Tooltips — always visible |

## Rules

1. **Never use arbitrary z-index** (`z-[9999]`) — add a token if a new layer is needed.
2. **Sticky header** uses `sticky` (1100) — below modals, above page content.
3. **Tooltips** must exceed modals when shown inside dialogs — `tooltip` (1700).

---

# 13. Breakpoints

**Source:** `packages/config/tokens/breakpoints.ts` → `screens`

| Name | Min width | Device category | Primary use |
|------|-----------|-----------------|-------------|
| *(default)* | 0 | **Mobile** | Single column, bottom-weighted CTAs |
| `sm` | 640px | Large mobile / landscape | 2-column grids begin |
| `md` | 768px | **Tablet** | Side-by-side layouts, mega menu |
| `lg` | 1024px | **Laptop** | Full nav, 3–4 column product grids |
| `xl` | 1280px | **Desktop** | Max content density |
| `2xl` | 1536px | **Ultra-wide** | Contained — content stays at 1400px max |

## Tailwind Usage

| Pattern | Example |
|---------|---------|
| Mobile-first override | `text-base md:text-lg` |
| Grid columns | `grid-cols-2 md:grid-cols-3 lg:grid-cols-4` |
| Spacing shift | `py-16 md:py-24` |
| Hide / show | `hidden lg:block` |

**Rule:** Design mobile-first. [VISION.md](./VISION.md) targets Indian mobile commerce — tokens assume 375px minimum viewport.

---

# 14. Grid System

**Source:** `packages/config/tokens/breakpoints.ts` → `grid`

| Property | Value | Token |
|----------|-------|-------|
| Columns | 12 | `grid.columns` |
| Gutter | 1.5rem (24px) | `grid.gutter` → `gap-6` |
| Margin | 1rem (16px) | `grid.margin` → `px-4` |

## Containers

Content is centered with max-width per breakpoint (see §4). Storefront default:

```
container mx-auto px-4   →  margin + max-width
max-w-7xl                →  1280px content (alternative)
```

At `2xl`, container caps at **1400px** — prevents ultra-wide line lengths.

## Typical Column Distributions

| Layout | Mobile | Tablet | Desktop |
|--------|--------|--------|---------|
| Product grid | 2 col | 3 col | 4 col |
| Homepage platforms | 1 col | 2 col | 3–4 col |
| PDP gallery + buy box | 1 col stack | 1 col stack | 7+5 split |
| Footer | 1 col | 2 col | 4 col |

## Gutters & Margins

| Context | Gutter | Class |
|---------|--------|-------|
| Product grid | 16px mobile / 24px desktop | `gap-4 lg:gap-6` |
| Section internal | 32px | `gap-breathe` |
| Page edge | 16px | `px-4` |

---

# 15. Responsive Tokens

Responsive behaviour is achieved by **combining** breakpoint tokens with spacing/type tokens — not separate per-breakpoint values for every property.

## Responsive Patterns

| Pattern | Mobile token | Desktop token | Example |
|---------|--------------|---------------|---------|
| Section padding | `py-16` | `py-24` | Homepage sections |
| Grid gap | `gap-4` | `gap-6` | Product grids |
| Hero headline | `display-lg` (36px) | `display-xl` (48px) | Brand Guidelines §11 |
| Container | full width - 32px | max 1400px | `container` |
| Navigation | drawer / bottom | horizontal bar | Component-level |

## Commerce-Specific

| Surface | Mobile | Desktop |
|---------|--------|---------|
| Product card image | 1:1 aspect | 1:1 aspect |
| PDP gallery | swipe carousel | thumbnail + main |
| Sticky add-to-cart | bottom bar | inline sidebar |
| Filter panel | drawer | sidebar |

**Rule:** Prefer **fewer breakpoints with clear jumps** over many micro-breakpoints. Five breakpoints (`sm`–`2xl`) are sufficient.

---

# 16. Accessibility Tokens

*Goals: [VISION.md §33](./VISION.md#33-accessibility-philosophy)* · *Brand: [02_BRAND_GUIDELINES.md §23](./02_BRAND_GUIDELINES.md#23-accessibility)*

## Touch Targets

| Token | Minimum | Application |
|-------|---------|-------------|
| Interactive target | **44×44px** | Buttons, nav links, icon buttons |
| Compact (dense UI) | **36×36px** | Admin tables only — not storefront CTAs |
| Spacing between targets | **8px** minimum | `gap-2` between tappable icons |

## Focus Ring

| Property | Token | Value |
|----------|-------|-------|
| Color | `--ring` | `var(--color-joy-500)` |
| Width | — | `2px` (`ring-2`) |
| Offset | — | `ring-offset-2` on light backgrounds |
| Glow variant | `shadow-glow-joy` | 3px spread — keyboard focus |

**Rule:** Never remove focus outlines without a visible replacement. Use `focus-visible:` — not `outline-none` alone.

## Contrast

Contrast is validated at the token layer.

| Pair | Requirement | Enforced in |
|------|-------------|-------------|
| Body text on `surface-cloud` | ≥ 4.5:1 | `contrast.test.ts` |
| White on `joy-700` (buttons) | ≥ 4.5:1 | `contrast.test.ts` |
| `trust-600` on cloud (large text) | ≥ 3:1 | `contrast.test.ts` |
| Muted text | ≥ 4.5:1 on surfaces | Manual review |

**Reference:** Brand color values in [02_BRAND_GUIDELINES.md §10](./02_BRAND_GUIDELINES.md#10-color-system). Run `vitest run tokens/contrast.test.ts` when changing color tokens.

## Reduced Motion

| Token / rule | Behaviour |
|--------------|-----------|
| `prefers-reduced-motion: reduce` | All transitions → `0.01ms` |
| `duration.instant` | Use for JS-gated animation skip |
| Essential motion | Opacity-only fades permitted |

Implemented globally in `packages/ui/src/globals.css` — do not duplicate per component.

---

# 17. CSS Variables

Runtime theme values live in `packages/ui/src/globals.css`. TypeScript tokens in `@repo/config` are the **authoring source**; CSS variables are the **runtime delivery** for Tailwind and shadcn/ui.

## Variable Categories

| Category | Pattern | Example |
|----------|---------|---------|
| Brand color (HSL) | `--color-{brand}-{step}` | `--color-joy-500: 25 95% 53%` |
| Surface | `--surface-{name}` | `--surface-cloud: 60 14% 98%` |
| Radius | `--radius-{role}` | `--radius-button: 0.5rem` |
| Shadow | `--shadow-{name}` | `--shadow-lift: 0 4px 12px...` |
| shadcn semantic | `--primary`, `--border`, etc. | Maps to brand vars |

## HSL Format

Color variables store **HSL components only** (no `hsl()` wrapper) to support Tailwind alpha:

```text
--color-joy-500: 25 95% 53%;
         ↓
Tailwind: hsl(var(--color-joy-500) / <alpha-value>)
```

**Helper:** `hexToHsl()` in `packages/config/tokens/index.ts` and `brand-semantics.ts`.

## Light / Dark

| Mode | Class | Status |
|------|-------|--------|
| Light | `:root` | **Production default** |
| Dark | `.dark` | Scaffolded — surface and joy overrides defined |

Dark mode overrides `surface-*` and selected `joy` steps. Full dark theme is future work — tokens are ready.

## Semantic Aliases (shadcn)

| CSS variable | Maps to | Status |
|--------------|---------|--------|
| `--primary` | `--color-joy-700` | Deprecated alias — prefer `joy-700` |
| `--background` | `--surface-cloud` | Deprecated alias — prefer `surface-cloud` |
| `--ring` | `--color-joy-500` | Active — focus rings |
| `--border` | neutral 200 HSL | Active |

**Source:** `brand-semantics.ts` → `shadcnAliases`

---

# 18. Tailwind Mapping

Tailwind config imports tokens from `@repo/config` and exposes them as utilities.

**Config path:** `packages/config/tailwind/tailwind.config.ts`  
**Consumed by:** `apps/web`, `apps/admin` via `@repo/config/tailwind`

## Import Map

| Tailwind key | Token source |
|--------------|--------------|
| `theme.extend.colors.joy` | CSS vars `--color-joy-*` (full 50–900 scale) |
| `theme.extend.colors.trust` | CSS vars `--color-trust-*` (500–700 in CSS) |
| `theme.extend.colors.surface` | CSS vars `--surface-*` |
| `theme.extend.fontSize` | `typography.ts` → `fontSize` |
| `theme.extend.spacing` | `spacing.ts` + `brand-spacing.ts` |
| `theme.extend.boxShadow` | `shadows.ts` + `brand-shadows.ts` |
| `theme.extend.zIndex` | `z-index.ts` |
| `theme.extend.screens` | `breakpoints.ts` → `screens` |
| `theme.container` | `breakpoints.ts` → `containers` |
| `theme.extend.borderRadius` | CSS vars `--radius-*` |

## Color Consumption Pattern

| Need | Correct | Incorrect |
|------|---------|-----------|
| Primary CTA background | `bg-joy-500 hover:bg-joy-600` | `bg-[#F97316]` |
| Page background | `bg-surface-cloud` | `bg-neutral-50` (unless token alias) |
| Muted caption | `text-surface-ink-muted` | `text-gray-500` |
| Focus state | `focus-visible:ring-2 ring-ring` | `focus:outline-none` |

## Utility Classes (globals.css)

| Class | Token |
|-------|-------|
| `shadow-soft` | `--shadow-soft` |
| `shadow-lift` | `--shadow-lift` |
| `shadow-floating` | `--shadow-floating` |
| `rounded-friendly` | `--radius-friendly` |
| `p-comfort` | `brandSpacing.comfort` |
| `gap-breathe` | `brandSpacing.breathe` |
| `text-product-name` | `fontSize['product-name']` |
| `text-price` | `fontSize.price` + `text-joy-700` |
| `text-section-title` | `fontSize['section-title']` + `font-display` |

---

# 19. TypeScript Token Structure

All tokens export from `packages/config/tokens/` as typed `const` objects.

## Package Entry

```text
@repo/config
  └── tokens/
        index.ts          ← barrel export + hexToHsl()
        colors.ts         ← primitive color scales
        brand-colors.ts   ← joy, trust, forest, etc.
        brand-surfaces.ts ← surface.light / .dark
        brand-semantics.ts← CSS var maps, shadcn aliases
        spacing.ts
        brand-spacing.ts
        radius.ts
        shadows.ts
        brand-shadows.ts
        motion.ts
        brand-motion.ts
        typography.ts
        z-index.ts
        breakpoints.ts
        opacity.ts
        blur.ts
        contrast.test.ts  ← WCAG AA enforcement
```

## Type Patterns

| Pattern | Description |
|---------|-------------|
| `ColorScale` | Object with keys `50`–`900` → hex string |
| `as const` | All token objects are readonly |
| Semantic alias | `export const joy: ColorScale = primary` |
| CSS var map | `brandCssVarMap` — HSL strings for injection |

## Consumption

| Consumer | Import pattern |
|----------|----------------|
| Tailwind config | `import { spacing, fontSize } from '../tokens/...'` |
| React components | Prefer Tailwind classes — not raw hex imports |
| Tests | `import { joy, trust } from './brand-colors'` |
| Future theming | `brandCssVarMap` for runtime theme builders |

## Color Token Boundary

| Layer | Location | Contains |
|-------|----------|----------|
| Brand meaning | `02_BRAND_GUIDELINES.md` | Why orange + navy, usage ratios |
| Primitive values | `colors.ts`, `brand-colors.ts` | Hex scales |
| Runtime | `globals.css` | HSL CSS variables |
| Utilities | Tailwind | `bg-joy-500`, `text-trust-700` |

**Do not import `colors.ts` hex directly in components** unless building tooling. Use Tailwind utilities or CSS variables.

---

# 20. Governance

## When to Add a Token

Add a new token when **all** of the following are true:

1. The value is used or will be used in **2+ places**
2. The value expresses a **design system decision** (not a one-off layout hack)
3. Existing tokens cannot compose the need
4. Brand Guidelines or VISION supports the pattern
5. Contrast / accessibility impact is assessed for color tokens

## When NOT to Create a Token

| Situation | Instead |
|-----------|---------|
| One-off marketing landing page layout | Page-scoped Tailwind, local component |
| Arbitrary positioning (`top: 37px`) | Tailwind arbitrary value with PR justification |
| New color outside brand palette | Request Brand Guidelines update first |
| Component-specific magic number used once | Keep in component until second use |
| Duplicate of existing token | Use existing token |

## Addition Process

| Step | Action |
|------|--------|
| 1 | Confirm value aligns with Brand Guidelines |
| 2 | Add to appropriate `packages/config/tokens/*.ts` file |
| 3 | Mirror in `globals.css` if CSS variable is needed |
| 4 | Extend `tailwind.config.ts` if new utility category |
| 5 | Update this document (§ relevant section) |
| 6 | Add / update `contrast.test.ts` for color changes |
| 7 | PR review from design system owner |

## Deprecation Process

1. Mark deprecated in this document and code comments
2. Add preferred replacement
3. Migrate consumers in same or follow-up PR
4. Remove after zero references

## Token Change Checklist

| # | Question |
|---|----------|
| 1 | Does this conflict with VISION.md or Brand Guidelines? |
| 2 | Is it primitive, semantic, or component-level? |
| 3 | Is the name consistent with §3 conventions? |
| 4 | Are CSS variables and TS tokens in sync? |
| 5 | Do contrast tests pass? |
| 6 | Are both `web` and `admin` affected? |
| 7 | Is this document updated? |

## Ownership

| Package | Owner |
|---------|-------|
| `@repo/config` tokens | Design system / frontend platform |
| `@repo/ui` globals + utilities | Design system |
| App-specific compositions | Product teams — must consume tokens |

---

## Appendix A: Color Tokens (Reference Only)

> **Full color strategy, scale purpose, and usage:** [05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md)

| Brand alias | Primitive scale | CSS prefix | Tailwind |
|-------------|-----------------|------------|----------|
| `joy` | `primary` | `--color-joy-*` | `joy-{step}` |
| `trust` | `accent` | `--color-trust-*` | `trust-{step}` |
| `forest` | `success` | `--color-forest-*` | `forest-{step}` |
| `sunrise` / `spark` | `warning` | `--color-sunrise-*` | `sunrise-{step}` |
| `ember` | `danger` | `--color-ember-*` | `ember-{step}` |
| `sky` | `info` | `--color-sky-*` | `sky-{step}` |
| `wonder` | standalone | `--color-wonder-500` | `wonder-{step}` |

| Surface | Hex (light) | Tailwind |
|---------|-------------|----------|
| `cloud` | `#FAFAF8` | `bg-surface-cloud` |
| `snow` | `#FFFFFF` | `bg-surface-snow` |
| `mist` | `#F5F5F3` | `bg-surface-mist` |
| `ink` | `#1A1A1A` | `text-surface-ink` |
| `ink-muted` | `#6B6B6B` | `text-surface-ink-muted` |

---

## Appendix B: Typography Tokens (Reference Only)

> **Full type scale, hierarchy, and usage:** [04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md) · brand summary: [02_BRAND_GUIDELINES.md §11](./02_BRAND_GUIDELINES.md#11-typography)

| Role | Token key | Family |
|------|-----------|--------|
| Display / headings | `font-display` | Manrope |
| Body | `font-sans` | Inter |
| Product name | `text-product-name` | Inter 14px/600 |
| Price | `text-price` | Inter 16px/700 + `joy-700` |
| Section title | `text-section-title` | Manrope 36px/700 |

**Source:** `packages/config/tokens/typography.ts`

---

## Appendix C: Quick Reference Card

```text
Package:     @repo/config
Runtime:     packages/ui/src/globals.css
Tailwind:    packages/config/tailwind/tailwind.config.ts

Spacing:     4px grid — comfort 24, breathe 32, hero 64
Radius:      button 8, card 12, dialog 16, hero 20
Shadow:      soft → lift → floating
Elevation:   0–5
Motion:      swift 150, delight 250, gentle 400
Z-index:     dropdown 1000 → tooltip 1700
Breakpoints: sm 640, md 768, lg 1024, xl 1280, 2xl 1536
Container:   max 1400px at 2xl
Grid:        12 col, gutter 24px, margin 16px
```

---

*Khilona Junction Design Tokens v1.0 — engineering layer for [VISION.md](./VISION.md) and [02_BRAND_GUIDELINES.md](./02_BRAND_GUIDELINES.md)*
