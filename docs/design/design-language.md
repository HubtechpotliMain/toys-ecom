# Khilona Junction — Design Language

**Document:** Design Language (Deliverable 5)  
**Version:** 1.0 (legacy brief)  
**Last updated:** July 6, 2026

> **Current source of truth:** [`KHILONA_DESIGN_CONSTITUTION.md`](./KHILONA_DESIGN_CONSTITUTION.md) — dual systems, anti-AI rules, quality checklist. Brand token details: [`docs/brand/README.md`](../brand/README.md).

Premium visual identity for Khilona Junction. This system must **not** look like a generic AI-generated or default Tailwind template.

---

## Brand Personality

| Trait | Expression |
|-------|------------|
| Premium | Refined typography, generous whitespace, restrained color |
| Playful | Rounded corners, warm accents, delightful micro-interactions |
| Trustworthy | Clear hierarchy, readable text, consistent patterns |
| Modern | Clean lines, subtle shadows, smooth motion |
| Fast | Skeleton loaders, instant feedback, no layout shift |

### Inspiration — Adopt

| Brand | Pattern to Adopt |
|-------|------------------|
| Apple | Product photography focus, minimal chrome, confident whitespace |
| LEGO | Playful color accents, age-appropriate visual language |
| Nike | Bold hero typography, high-contrast CTAs |
| Linear | Precise spacing, subtle borders, dark mode excellence |
| Stripe | Clear data presentation, trustworthy form design |
| Shopify | E-commerce patterns done right — cart, checkout clarity |

### Anti-Patterns — Avoid

| Anti-Pattern | Why |
|--------------|-----|
| Uniform card grids everywhere | Feels templated; vary layout rhythm |
| Default shadcn unchanged | Customize tokens, radius, shadows |
| Purple gradient heroes | Generic AI aesthetic |
| Excessive shadows | Flat with subtle elevation only |
| Centered everything | Asymmetric layouts feel more premium |
| Stock illustration overload | Use photography and subtle icons |

---

## Color Palette

### Light Mode

| Token | Hex | Usage |
|-------|-----|-------|
| `--kj-bg` | `#FAFAF8` | Page background (warm white) |
| `--kj-surface` | `#FFFFFF` | Cards, modals |
| `--kj-text` | `#1A1A1A` | Primary text |
| `--kj-text-muted` | `#6B6B6B` | Secondary text |
| `--kj-primary` | `#E85D4C` | Primary CTA (warm coral — playful, not aggressive) |
| `--kj-primary-hover` | `#D44E3E` | CTA hover |
| `--kj-accent` | `#4A90D9` | Links, informational (trust blue) |
| `--kj-success` | `#2D8F5F` | In stock, success states |
| `--kj-warning` | `#E5A020` | Low stock, alerts |
| `--kj-error` | `#D94040` | Errors, out of stock |
| `--kj-border` | `#E8E8E4` | Subtle borders |
| `--kj-ring` | `#E85D4C33` | Focus rings |

### Dark Mode

| Token | Hex | Usage |
|-------|-----|-------|
| `--kj-bg` | `#0F0F0F` | Page background |
| `--kj-surface` | `#1A1A1A` | Cards |
| `--kj-text` | `#F5F5F5` | Primary text |
| `--kj-text-muted` | `#9B9B9B` | Secondary |
| `--kj-primary` | `#F07060` | CTA (slightly lighter for contrast) |
| `--kj-border` | `#2A2A2A` | Borders |

### Semantic Colors

- **Age badges:** Soft pastels per age group (0-2 pink, 2-4 yellow, 4-6 green, 6-8 blue, 8-12 purple, 12+ neutral)
- **Safety certified:** Green shield icon with `#2D8F5F`

---

## Typography

### Font Stack

| Role | Font | Fallback |
|------|------|----------|
| Display | `DM Sans` or `Outfit` | system-ui, sans-serif |
| Body | `Inter` | system-ui, sans-serif |
| Mono | `JetBrains Mono` | monospace |

Load via `next/font` with `display: swap` and subset for Latin + Devanagari (future).

### Scale

| Token | Size | Weight | Line Height | Usage |
|-------|------|--------|-------------|-------|
| `display-xl` | 48px / 3rem | 700 | 1.1 | Hero headlines |
| `display-lg` | 36px / 2.25rem | 700 | 1.15 | Section headers |
| `heading-lg` | 24px / 1.5rem | 600 | 1.3 | Page titles |
| `heading-md` | 20px / 1.25rem | 600 | 1.35 | Card titles |
| `body-lg` | 18px / 1.125rem | 400 | 1.6 | Lead paragraphs |
| `body-md` | 16px / 1rem | 400 | 1.6 | Body text |
| `body-sm` | 14px / 0.875rem | 400 | 1.5 | Captions, meta |
| `label` | 12px / 0.75rem | 500 | 1.4 | Labels, badges (uppercase tracking) |

---

## Spacing System

Base unit: **4px**

| Token | Value | Usage |
|-------|-------|-------|
| `space-1` | 4px | Tight internal padding |
| `space-2` | 8px | Icon gaps |
| `space-3` | 12px | Compact padding |
| `space-4` | 16px | Default padding |
| `space-6` | 24px | Card padding |
| `space-8` | 32px | Section gaps |
| `space-12` | 48px | Section margins |
| `space-16` | 64px | Large section breaks |
| `space-24` | 96px | Hero padding |

---

## Grid System

| Breakpoint | Width | Columns | Gutter |
|------------|-------|---------|--------|
| `sm` | 640px | 4 | 16px |
| `md` | 768px | 8 | 20px |
| `lg` | 1024px | 12 | 24px |
| `xl` | 1280px | 12 | 24px |
| `2xl` | 1440px | 12 | 32px |

Max content width: **1280px** (centered). Full-bleed heroes extend to viewport.

---

## Components

### Cards

| Variant | Spec |
|---------|------|
| Product card | Image 4:3 ratio, title 2-line clamp, price bold, rating stars, age badge |
| Collection card | Image 16:9, overlay gradient, title white on image |
| Info card | No image; icon + title + description; subtle border |

Border radius: `12px` (cards), `8px` (buttons/inputs).  
Shadow: `0 1px 3px rgba(0,0,0,0.06)` — never heavy drop shadows.

### Buttons

| Variant | Style |
|---------|-------|
| Primary | `--kj-primary` fill, white text, 44px min height |
| Secondary | Outline `--kj-border`, text color |
| Ghost | No border; hover background |
| Destructive | `--kj-error` fill |

All buttons: `font-weight: 500`, `border-radius: 8px`, focus ring visible.

### Inputs

- Height: 44px (touch-friendly)
- Border: 1px `--kj-border`; focus: `--kj-ring`
- Label above input; error message below in `--kj-error`
- Floating labels only on checkout (space constraint)

### Navigation

| Element | Spec |
|---------|------|
| Header | Sticky; logo left; nav center (desktop); search + cart + account right |
| Mega menu | Full-width panel; category images; 2-column layout |
| Mobile nav | Bottom tab bar: Home, Categories, Search, Cart, Account |
| Breadcrumbs | `Home > Category > Product`; schema.org markup |

### Product Cards

```
┌─────────────────────┐
│                     │
│      [Image]        │  ← 4:3, object-fit cover, hover zoom 1.03
│                     │
├─────────────────────┤
│ ♡ (wishlist)        │  ← top-right overlay
│ Age: 3-5            │  ← badge
│ Product Title Here  │  ← 2-line clamp
│ ★★★★☆ (128)        │
│ ₹1,299  ₹999        │  ← strikethrough MRP
│ [Add to Cart]       │  ← appears on hover (desktop)
└─────────────────────┘
```

### Hero Sections

- Full-bleed background image or subtle gradient
- Single headline (`display-xl`) + one subline + one CTA
- No carousel with 5+ slides; max 1-2 rotating campaigns
- Mobile: stack vertically; image below text or as background with overlay

---

## Motion Principles

### Library

Framer Motion for page transitions and complex animations. CSS transitions for hovers.

### Rules

1. **Enhance, never block** — animations must not delay interaction
2. **Respect `prefers-reduced-motion`** — disable non-essential motion
3. **Duration:** 150–300ms for micro; 300–500ms for page transitions
4. **Easing:** `cubic-bezier(0.4, 0, 0.2, 1)` default

### Patterns

| Pattern | Implementation |
|---------|----------------|
| Page transition | Fade + subtle Y translate (8px) |
| Skeleton loading | Shimmer pulse on placeholder shapes |
| Image load | Blur-up from blurhash → sharp |
| Add to cart | Button scale 0.95 → 1.0 + cart icon bounce |
| Toast notifications | Slide in from top-right; auto-dismiss 4s |
| Empty states | Gentle fade-in illustration + CTA |
| Success (order placed) | Confetti-free; checkmark draw animation |

---

## Icons

- **Library:** Lucide React (consistent stroke width)
- **Size:** 20px inline, 24px navigation, 16px meta
- **Style:** Outlined default; filled for active states only

---

## Illustrations

- Minimal custom illustrations for empty states and error pages
- No generic stock art; prefer photography of real products
- Age-group icons: simple, friendly, not childish

---

## Accessibility

| Requirement | Standard |
|-------------|----------|
| WCAG level | 2.2 AA minimum |
| Color contrast | 4.5:1 text; 3:1 large text and UI |
| Focus indicators | Visible on all interactive elements |
| Screen readers | Semantic HTML; ARIA only where needed |
| Touch targets | 44×44px minimum |
| Motion | `prefers-reduced-motion` respected |
| Forms | Labels, errors announced; logical tab order |

Target: Lighthouse Accessibility **100**.

---

## Responsive Design

Mobile-first breakpoints. Test at 375px, 768px, 1024px, 1440px.

| Pattern | Mobile | Desktop |
|---------|--------|---------|
| Navigation | Bottom tabs + hamburger | Horizontal mega nav |
| Product grid | 2 columns | 3–4 columns |
| PDP gallery | Swipe carousel | Thumbnail strip + main image |
| Checkout | Single column steps | Sidebar order summary |
| Filters | Bottom sheet | Left sidebar |

---

## Design Tokens

Implemented via Tailwind extension in `packages/config/tailwind/` and CSS variables in `packages/ui`.

```css
/* Example token structure — not implementation code */
:root {
  --kj-bg: #FAFAF8;
  --kj-primary: #E85D4C;
  --kj-radius-card: 12px;
  --kj-radius-button: 8px;
  --kj-shadow-sm: 0 1px 3px rgba(0,0,0,0.06);
  --kj-font-display: 'DM Sans', system-ui, sans-serif;
  --kj-font-body: 'Inter', system-ui, sans-serif;
}
```

---

## Component Naming Standards

| Context | Convention | Example |
|---------|------------|---------|
| React components | PascalCase, domain prefix | `ProductCard`, `MegaNav`, `CheckoutForm` |
| UI primitives | shadcn convention | `Button`, `Input`, `Dialog` |
| Layout components | `Layout` suffix | `ShopLayout`, `AccountLayout` |
| Page components | In `app/` routes only | `page.tsx` |
| CSS modules | kebab-case | `product-card.module.css` (if used) |

No `KJ` prefix on components — domain names provide sufficient namespacing.

---

## Dark Mode

- System preference default; manual toggle in account settings
- All tokens have dark variants
- Images: no inversion; slight brightness reduction via overlay if needed
- Elevation via border contrast, not shadows

---

## Related Documents

- [Product Vision](../product/vision.md)
- [Enterprise Constitution](../001-enterprise-constitution.md)
- [packages/ui/docs/design-system.md](../../packages/ui/docs/design-system.md)
