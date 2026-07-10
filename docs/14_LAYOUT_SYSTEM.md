# Khilona Junction — Layout System

**Official Page Structure, Grid & Spatial Composition Standards**

*Version 1.1*

---

## Document Authority

| Document | Role |
|----------|------|
| **[VISION.md](./VISION.md)** | UI philosophy (§18), IA, homepage blueprint (§25), mobile-first |
| **[02_BRAND_GUIDELINES.md](./02_BRAND_GUIDELINES.md)** | IA (§26), homepage rules (§29), spacing (§12) |
| **[03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md)** | Spacing, grid, breakpoints, containers |
| **[04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md)** | Reading width, measure |
| **[05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md)** | Surfaces — cloud, snow, mist |
| **[11_COMPONENT_LIBRARY.md](./11_COMPONENT_LIBRARY.md)** | Layout components, page patterns |
| **[15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md)** | Breakpoint behaviour per layout |
| **[16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md)** | Landmarks, focus, skip links |
| **14_LAYOUT_SYSTEM.md** (this document) | **Complete layout system** |

**Rules:**

1. Layout values come from tokens — [03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md). Do not invent spacing.
2. Homepage constraints — [02_BRAND_GUIDELINES.md §29](./02_BRAND_GUIDELINES.md#29-homepage-philosophy).
3. Railway layout grammar — [02_BRAND_GUIDELINES.md §21](./02_BRAND_GUIDELINES.md#21-railway-design-language).

**Audience:** Designers, frontend engineers, product designers, AI agents.

---

# Layout Philosophy

Layout is **how trust scales**. Premium e-commerce feels calm because every page shares the same spatial grammar — predictable containers, generous air, one focal path.

| Layout communicates | Layout must not |
|---------------------|-----------------|
| Hierarchy | Chaos |
| Confidence | Marketplace clutter |
| Journey (station → platform → product) | Maze of equal-weight blocks |
| Product as hero | UI chrome dominating photography |

**Designer note:** When in doubt, add whitespace — [02_BRAND_GUIDELINES.md §12](./02_BRAND_GUIDELINES.md#12-spacing-system).

**Engineering note:** Compose pages from `container` + `grid` + section components — not page-specific CSS.

**AI note:** Default storefront page = `Header` → `main` → sections with `py-16 md:py-24` → `Footer`.

---

# Layout Principles

| # | Principle | Rationale |
|---|-----------|-----------|
| 1 | **One primary column of intent** | User knows where to look |
| 2 | **Mobile-first structure** | India traffic — [15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md) |
| 3 | **12-column grid** | Flexible, industry-standard — [03_DESIGN_TOKENS.md §14](./03_DESIGN_TOKENS.md#14-grid-system) |
| 4 | **Tokenized spacing only** | Consistency across storefront + admin |
| 5 | **Photography breaks the grid intentionally** | Hero, PDP gallery — controlled full-bleed |
| 6 | **Sticky with purpose** | Header, PDP buy bar — not everything |
| 7 | **Railway as divider grammar** | Tracks between sections — not decoration |
| 8 | **Landmark structure** | `header`, `main`, `footer`, `nav` — [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md) |

---

# Visual Hierarchy

| Level | Element | Treatment |
|-------|---------|-----------|
| 1 | Hero / PDP product image | Largest visual mass |
| 2 | Primary CTA | `joy-500` — one per viewport |
| 3 | Section title | `text-section-title` — [04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md) |
| 4 | Product grid | Repeated rhythm |
| 5 | Secondary links | Muted ink |

---

# Information Hierarchy

Maps to station journey — [02_BRAND_GUIDELINES.md §26](./02_BRAND_GUIDELINES.md#26-information-architecture--navigation-philosophy):

```text
Global nav (persistent)
    → Page title / breadcrumb
        → Primary content (PLP grid, PDP buy box)
            → Supporting (trust, reviews, recommendations)
                → Footer meta
```

**Rule:** Primary content gets widest column; supporting content subordinate.

---

# Content Hierarchy

| Tier | Content type | Width |
|------|--------------|-------|
| **Primary** | Products, checkout form, cart lines | Full content column |
| **Secondary** | Filters, sidebar nav | Narrow column (admin/account) |
| **Tertiary** | Legal, meta links | Footer columns |
| **Prose** | Editorial, descriptions | `max-w-prose` — [04_TYPOGRAPHY.md §8](./04_TYPOGRAPHY.md#8-reading-width) |

---

# Whitespace Philosophy

> Premium = whitespace.

| Token | Value | Use |
|-------|-------|-----|
| `comfort` | 24px | Card interior |
| `breathe` | 32px | Between components in section |
| `hero` | 64px | Section vertical padding baseline |

**Between sections:** `py-16` mobile, `py-24` desktop — [02_BRAND_GUIDELINES.md §12](./02_BRAND_GUIDELINES.md#12-spacing-system).

Never compress spacing to fit more products above fold on mobile.

---

# Section Rhythm

```text
[Section padding top]
  SectionHeader (title + optional action)
  [gap-breathe]
  Content (grid | stack | carousel)
[Section padding bottom]
[Optional: Railway track divider]
[Next section...]
```

| Property | Mobile | Desktop |
|----------|--------|---------|
| Section `py` | 64px (`py-16`) | 96px (`py-24`) |
| Title → content | 24–32px | 32px |
| Card grid gap | 16px (`gap-4`) | 24px (`gap-6`) |

---

# Container Philosophy

| Layer | Role |
|-------|------|
| **Viewport** | Full browser width |
| **Container** | Centred max-width + horizontal margin |
| **Content** | Grid inside container |
| **Prose** | Narrower max-width inside content |

Default: `container mx-auto px-4` — [03_DESIGN_TOKENS.md §4](./03_DESIGN_TOKENS.md#4-spacing-tokens).

---

# Grid Philosophy

- **12 columns** at all breakpoints (mental model)
- **Column count used** varies: 2/3/4 col product grids
- **Subgrid** via CSS grid on parent — children span `col-span-*`
- **Asymmetric splits** for PDP: 7+5 at `lg+`

Source: `packages/config/tokens/breakpoints.ts` → `grid`

---

# 12 Column Grid

| Property | Value |
|----------|-------|
| Columns | 12 |
| Gutter | 24px (`1.5rem`, `gap-6`) |
| Margin | 16px (`1rem`, `px-4`) |

## Common Spans

| Layout | Mobile | Tablet | Desktop |
|--------|--------|--------|---------|
| Full width | 12 | 12 | 12 |
| PDP gallery | 12 | 12 | 7 |
| PDP buy box | 12 | 12 | 5 |
| Sidebar + main | 12 stack | 12 stack | 3 + 9 |
| Footer cols | 12 | 6+6 | 3×4 |

---

# Container & Max Widths

> **Token reference:** [03_DESIGN_TOKENS.md §4 & §14](./03_DESIGN_TOKENS.md)

| Breakpoint | Container max |
|------------|---------------|
| `sm` | 640px |
| `md` | 768px |
| `lg` | 1024px |
| `xl` | 1280px |
| `2xl` | **1400px** |

| Alias | Width | Use |
|-------|-------|-----|
| `max-w-7xl` | 1280px | Alternative content cap |
| `max-w-prose` | ~65ch | Editorial, PDP description |
| `max-w-3xl` | Admin docs |

---

# Reading Width

Paragraphs and long descriptions: **60–75 characters** — [04_TYPOGRAPHY.md §8](./04_TYPOGRAPHY.md#8-reading-width).

Headlines may span full container; body copy must not.

---

# Gutters & Margins

| Context | Gutter | Class |
|---------|--------|-------|
| Product grid | 16px → 24px | `gap-4 lg:gap-6` |
| Form fields | 16px | `space-y-4` |
| Page edge | 16px | `px-4` |
| Carousel slides | 16px | `gap-4` |

---

# Spacing Between Elements

| Between | Token / class |
|---------|---------------|
| Sections | `py-16 md:py-24` |
| Section title → grid | `gap-6` or `mb-8` |
| Cards in grid | `gap-4 lg:gap-6` |
| Stack items in card | `space-y-2` to `space-y-4` |
| Form fields | `space-y-4` |

---

# Page Structure

## Global Shell (All Storefront Pages)

```text
┌─────────────────────────────────────┐
│ AnnouncementBar (optional)          │
├─────────────────────────────────────┤
│ Header (sticky)                     │
├─────────────────────────────────────┤
│ main                                │
│   [page content sections]           │
├─────────────────────────────────────┤
│ Footer                              │
└─────────────────────────────────────┘
```

Landmarks: [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md)

---

## Homepage

*Section order: VISION.md §25 · Max hero objects: [02_BRAND_GUIDELINES.md §29](./02_BRAND_GUIDELINES.md#29-homepage-philosophy)*

| # | Section | Layout |
|---|---------|--------|
| 1 | Hero | Full width; max 4 objects |
| 2 | Shop by Passion (PlatformGrid) | 1→2→4 col |
| 3 | New Arrivals (ArrivalBoard) | Product carousel / grid |
| 4 | Shop by Age | Secondary grid |
| 5 | Trust (WhyKhilona) | 3-col features |
| 6 | Editor's Picks / Trending | Horizontal rail |
| 7 | Newsletter | Single column centred |

Between major sections: optional **track divider** (max 1 per viewport).

---

## Collection / PLP

| Zone | Layout |
|------|--------|
| Header area | Title + description (`max-w-prose`) |
| Toolbar | Filters drawer (mobile) / sidebar (desktop future) |
| Grid | 2 → 3 → 4 columns |
| Pagination | Centred bottom |

---

## Product Page (PDP)

| Zone | Mobile | Desktop |
|------|--------|---------|
| Gallery | Full width swipe | Col 7 sticky optional |
| Buy box | Below gallery | Col 5 sticky |
| Tabs | Full width stack | Full width below split |
| Recommendations | Carousel | Carousel |

**Sticky:** `ProductStickyBar` mobile bottom — add to cart.

---

## Cart · Checkout · Wishlist

| Page | Layout |
|------|--------|
| **Cart** | Single column lines + summary card; recommendations below |
| **Checkout** | Single column form; summary sticky on desktop right col |
| **Wishlist** | Same grid as PLP |

**No mascot** in checkout layout — [07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md).

---

## Account · Search · Admin · Seller

| Surface | Layout |
|---------|--------|
| **Account** | Sidebar (mist) + main content — 3+9 at `lg` |
| **Search** | Results grid; command overlay full viewport |
| **Admin** | Sidebar + dense data table — [11_COMPONENT_LIBRARY.md](./11_COMPONENT_LIBRARY.md) |
| **Seller** | Dashboard cards + tables — future |
| **Dashboard** | Stat cards row + charts 2-col |

---

# Global Regions

## Header

| Property | Value |
|----------|-------|
| Position | `sticky` top, `z-sticky` |
| Height | Fixed — prevent CLS |
| Content | Logo · nav · search · cart · account |
| Background | `surface-cloud` or glass |

## Announcement Bar

Above header; full width; single line; dismissible.

## Mega Menu

Full-width panel below header — 📋 [15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md).

## Footer

`surface-mist`; 1 → 2 → 4 columns; legal row full width.

---

# Section Templates

| Template | Structure |
|----------|-----------|
| **Two column** | `grid lg:grid-cols-2 gap-8` |
| **Three column** | `grid md:grid-cols-3 gap-6` — features, trust |
| **Sidebar layout** | `grid lg:grid-cols-12` → 3+9 or 4+8 |
| **Dashboard** | Card grid + full-width table below |
| **Empty state** | Centred single column `max-w-md` + illustration |
| **Loading** | Skeleton mirrors final layout |
| **Skeleton** | Same grid as content — no layout shift |
| **Error** | Centred message + CTA; 404 may include mascot once |

---

# Responsive Layout Strategy

Mobile defines structure; desktop enhances density — full spec: [15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md).

| Pattern | Mobile | Desktop |
|---------|--------|---------|
| Nav | Drawer / icon bar | Horizontal |
| PLP columns | 2 | 4 |
| PDP | Stack | 7+5 |
| Sidebar | Hidden / drawer | Visible |

---

# Container Queries

> **v1:** Viewport breakpoints are primary — [03_DESIGN_TOKENS.md §13](./03_DESIGN_TOKENS.md#13-breakpoints).  
> **v2:** Container queries complement breakpoints for **component-level** responsiveness.

CSS Container Queries let components adapt to **parent width**, not screen width. Essential when the same component appears in a sidebar, modal, and full-page grid.

## When to Use

| Scenario | Use container query |
|----------|---------------------|
| Product card in 4-col grid vs 2-col vs carousel | Yes — card reflows by container |
| Card inside dashboard widget (narrow) | Yes |
| PDP recommendation rail vs full PLP | Yes |
| Page-level nav drawer vs horizontal nav | No — viewport breakpoint |
| Homepage section column count | No — viewport breakpoint |
| Full-page checkout layout | No — viewport breakpoint |

## When Not to Use

| Scenario | Reason |
|----------|--------|
| Global navigation | Viewport-driven — user expects device behaviour |
| Typography scale | Root / viewport — [04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md) |
| Performance-critical first paint | Breakpoints compile statically in Tailwind v3 |
| Unknown container context | Fallback to viewport rules |

## Component-Level Responsiveness

| Component | Container name | Query behaviour |
|-----------|----------------|-----------------|
| `ProductCard` | `card` | Stack actions when `< 200px` |
| `ProductGrid` | `grid` | Auto column count by container width |
| `FilterPanel` | `sidebar` | Collapse groups when narrow |
| `StatCard` | `stat` | Hide sparkline when `< 160px` |

Pattern:

```text
parent → container-type: inline-size
child  → @container (min-width: 200px) { ... }
```

## Future Migration

| Phase | Action |
|-------|--------|
| **Now** | Viewport breakpoints for all page layouts |
| **Phase 2** | Add `container-type` to `ProductCard`, `ProductGrid` wrappers |
| **Phase 3** | Token `@container` rules in `packages/config/tailwind/` |
| **Phase 4** | Figma component variants annotated with container breakpoints — [12_FIGMA_SYSTEM.md](./12_FIGMA_SYSTEM.md) |

**Rule:** Container queries **extend** breakpoints — never replace page-level responsive strategy.

**Engineering note:** Test container queries inside modals and split-pane layouts — viewport `lg` may be true while component container is narrow.

---

# Sticky & Floating Elements

| Element | Sticky? | z-index |
|---------|---------|---------|
| Header | Yes | 1100 |
| Announcement | Optional | 1200 |
| PDP sticky bar (mobile) | Bottom fixed | 1100 |
| PDP buy box (desktop) | Sticky in column | — |
| Filter bar PLP | Optional top | 1100 |
| Toast | Fixed | 1600 |

**Rule:** Max 2 sticky regions per viewport.

---

# Safe Areas

| Area | Inset |
|------|-------|
| iOS notch | `env(safe-area-inset-*)` on fixed bottom bars |
| Thumb zone | Primary CTA in bottom 40% on mobile |
| Focus ring | 2px offset — don't clip with `overflow-hidden` |

---

# Scroll Behaviour

| Behaviour | Rule |
|-----------|------|
| Default | Native scroll — no hijacking |
| Scroll restoration | Next.js default on navigation |
| Anchor links | `scroll-margin-top` = header height |
| Horizontal | Carousels only — not page |
| Parallax | **Forbidden** — [08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md) |

---

# Layout Performance

Layout is a **Core Web Vitals surface**. Unstable layout destroys trust faster than slow paint. Every layout decision must protect **CLS** (Cumulative Layout Shift) and **LCP** (Largest Contentful Paint).

> **Performance budget:** [VISION.md §34](./VISION.md#34-performance-philosophy--budget) · **Images:** [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md)

| Technique | Rule | Rationale |
|-----------|------|-----------|
| **CLS prevention** | No layout shift after first paint | Google ranking + perceived quality |
| **Container stability** | Fixed heights for header, announcement bar | Sticky chrome must not resize on load |
| **Skeleton height matching** | Skeleton = final content dimensions | Swap without jump |
| **Reserved image space** | `width` + `height` or aspect-ratio box before load | Largest CLS source on commerce sites |
| **Aspect ratio** | Product card 1:1; hero 16:9 or 4:5; PDP gallery 1:1 | Consistent grid; no reflow |
| **Hydration stability** | Server HTML matches client first paint | No flash of reordered content |

## CLS Prevention

| Source | Prevention |
|--------|------------|
| Web fonts | `font-display: swap` + fallback metrics — [04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md) |
| Images | Next `Image` with dimensions; `sizes` + `srcset` |
| Ads / embeds | Reserved slot or lazy below fold |
| Dynamic injection | Never insert above existing content without reserved space |
| Sticky bars | Pre-allocate height in layout shell |

**Target:** CLS **< 0.1** on mobile Lighthouse — [VISION.md §34](./VISION.md#34-performance-philosophy--budget).

## Container Stability

| Element | Stable dimension |
|---------|------------------|
| Header | Fixed `h-*` — never auto-height on scroll |
| Announcement bar | Single line; collapse animates height predictably |
| Product card image | `aspect-square` always |
| PDP gallery | Fixed aspect container |
| Footer | Load after main; no push-up of hero |

## Skeleton Height Matching

Skeleton layouts must mirror final layout — [Section Templates](#section-templates).

| Page | Skeleton rule |
|------|---------------|
| PLP | Same grid cols + card aspect ratio as loaded state |
| PDP | Gallery box + buy box stack heights match |
| Cart | Line item row height = loaded row |
| Homepage | Hero placeholder = hero aspect ratio |

**Rule:** Never use a generic spinner where a grid skeleton is known.

## Reserved Image Space

| Context | Aspect ratio | Notes |
|---------|--------------|-------|
| Product card | 1:1 | `aspect-square` on wrapper |
| Hero | 16:9 desktop / 4:5 mobile | Per breakpoint — [15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md) |
| PDP main | 1:1 | Gallery thumb strip fixed height |
| Platform tile | 4:3 | Editorial collections |
| Avatar | 1:1 | Fixed `w-* h-*` |

Blur placeholder (LQIP) fills the reserved box — content does not jump when image resolves.

## Hydration Stability

| Pattern | Rule |
|---------|------|
| Client-only reorder | **Forbidden** on above-fold content |
| `useEffect` layout changes | Below fold only |
| Conditional render | Server and client must agree on initial structure |
| Cart badge count | Update in place; don't resize header |
| Filters | Sheet opens on interaction — not on hydrate |

**Engineering note:** Prefer React Server Components for catalog layout; hydrate interactivity into stable slots.

**Designer note:** Design loading and loaded states together — not as afterthoughts.

**AI note:** Every `Image` and card grid must include aspect-ratio wrapper before implementing features.

---

# Railway Layout Language

> Grammar not decoration — [02_BRAND_GUIDELINES.md §21](./02_BRAND_GUIDELINES.md#21-railway-design-language)

| Element | Layout use |
|---------|------------|
| **Platform divider** | Section label + horizontal rule |
| **Track divider** | `━━━━━━━━━━●━━━━━━━━━━` between homepage sections — max 1/viewport |
| **Journey timeline** | Horizontal steps order tracking — account |

---

# Layout Tokens

> **Do not redefine.** [03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md)

| Semantic | Token / class |
|----------|---------------|
| Page bg | `bg-surface-cloud` |
| Card | `bg-surface-snow` |
| Section pad | `py-16 md:py-24` |
| Container | `container mx-auto px-4` |
| Grid gap | `gap-4 lg:gap-6` |
| Card pad | `p-comfort` / `p-6` |

---

# Layout Examples

## Good

| Example | Why |
|---------|-----|
| Homepage: hero → platforms → arrivals | Clear journey |
| PDP: gallery left, buy box sticky right | Commerce priority |
| Checkout: single column, calm | Trust |
| PLP: 2-col mobile grid | Thumb-friendly cards |

## Bad

| Example | Why |
|---------|-----|
| 6 homepage carousels stacked | No hierarchy |
| Sidebar + sidebar + content | Clutter |
| Full-width text 1440px | Unreadable |
| Sticky header + sticky filter + sticky bar | Viewport starvation |

---

# Anti-Patterns

| Anti-pattern | Fix |
|--------------|-----|
| Page-specific margin hacks | Tokens |
| `100vw` horizontal scroll | `overflow-x-hidden` at root only if needed |
| Nested containers | One container per section |
| Equal-weight everything | Visual hierarchy |
| Railway track every 200px | Max 1 divider per viewport |
| Div soup layout | Semantic landmarks |

---

# Future Expansion

| Initiative | Layout impact |
|------------|---------------|
| Container queries | Component-level density — see [Container Queries](#container-queries) |
| Mobile app | Bottom nav shell — [15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md) |
| Retail POS | Split receipt + catalog |
| RTL | Logical properties — mirror grid |
| `Container` primitive | `@repo/ui` wrapper |

---

# Governance

| Change | Owner |
|--------|-------|
| New page template | Product design + design system |
| Grid span changes | Frontend + design review |
| Homepage section order | Product + brand — VISION §25 |

---

# Versioning

| Version | Scope |
|---------|-------|
| 1.0 | Storefront + admin layout patterns |
| 1.1 | Layout performance (CWV); container queries strategy |
| Minor | New section template |
| Major | Grid system change |

---

## Layout Review Checklist

| ☐ | Item |
|---|------|
| ☐ | Uses container + 12-col grid |
| ☐ | Section rhythm `py-16 md:py-24` |
| ☐ | One primary CTA per viewport |
| ☐ | Landmarks: header, main, footer |
| ☐ | Reading width on prose |
| ☐ | Sticky elements ≤ 2 |
| ☐ | Images reserve space (aspect ratio) |
| ☐ | Skeleton matches loaded layout height |
| ☐ | CLS < 0.1 — no above-fold layout shift |
| ☐ | Responsive spec in [15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md) |
| ☐ | a11y: [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md) |

---

*Khilona Junction Layout System v1.1*
