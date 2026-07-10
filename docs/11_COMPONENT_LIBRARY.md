# Khilona Junction — Component Library

**Enterprise Design System · Component Inventory & Specifications**

*Version 1.1*

---

## Document Authority

| Document | Role |
|----------|------|
| **[VISION.md](./VISION.md)** | UI philosophy (§18), component philosophy (§19), architecture |
| **[02_BRAND_GUIDELINES.md](./02_BRAND_GUIDELINES.md)** | Component naming (§28), homepage rules (§29) |
| **[03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md)** | Token architecture — all components consume tokens |
| **[04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md)** | Type roles per component |
| **[05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md)** | Colour variants, states, surfaces |
| **[08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md)** | Motion per component class |
| **[09_ILLUSTRATION_SYSTEM.md](./09_ILLUSTRATION_SYSTEM.md)** | Illustrated empty states |
| **[10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md)** | Image components, frames |
| **[12_FIGMA_SYSTEM.md](./12_FIGMA_SYSTEM.md)** | Figma libraries, variables, handoff |
| **[13_ICON_SYSTEM.md](./13_ICON_SYSTEM.md)** | Icon standards — Lucide + railway icons |
| **[14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md)** | Page layout patterns — Container, Section, Grid |
| **[15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md)** | Responsive behaviour per component |
| **[16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md)** | Accessibility requirements per component |
| **[17_STOREFRONT_BLUEPRINT.md](./17_STOREFRONT_BLUEPRINT.md)** | Page-level component composition |
| **[18_ADMIN_BLUEPRINT.md](./18_ADMIN_BLUEPRINT.md)** | Admin module component composition |
| **11_COMPONENT_LIBRARY.md** (this document) | **Complete component system** |

**Rules:**

1. Components **consume** tokens — never hardcode values. See [03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md).
2. **Brand naming** for commerce patterns — [02_BRAND_GUIDELINES.md §28](./02_BRAND_GUIDELINES.md#28-component-naming-engineering).
3. If a spec conflicts with **VISION.md**, VISION wins.

**Audience:** Designers, frontend engineers, AI agents, QA.

**Packages:**

```text
@repo/config   → tokens
@repo/ui       → primitives + patterns (design system)
apps/web       → storefront compositions
apps/admin     → admin compositions
```

**Status legend:** ✅ Implemented · 🟡 Partial · 📋 Planned

---

# Component Philosophy

Every interface is composed from **reusable, documented components** — not one-off markup per page.

| Principle | Meaning |
|-----------|---------|
| **System over screens** | One `Button`, not `ButtonV2` |
| **Variants over forks** | `variant`, `size`, `intent` props |
| **Tokens over CSS** | Tailwind utilities from `@repo/config` |
| **Composition over inheritance** | Small pieces combine into patterns |
| **Accessibility by default** | Radix primitives, WCAG AA |
| **Performance is UX** | Lazy, split, skeleton-first |

*Source: [VISION.md §18–19](./VISION.md#18-ui-philosophy)*

---

# Component Architecture

```
┌─────────────────────────────────────────────────────────┐
│  apps/web · apps/admin  (compositions, page-specific)    │
├─────────────────────────────────────────────────────────┤
│  @repo/ui/patterns  (ProductCard, CategoryCard, …)      │
├─────────────────────────────────────────────────────────┤
│  @repo/ui/components  (Button, Dialog, …)  Radix + CVA  │
├─────────────────────────────────────────────────────────┤
│  @repo/config/tokens + globals.css                       │
└─────────────────────────────────────────────────────────┘
```

**Import rule:** Primitives from `@repo/ui/*`. Page sections from `apps/*/components` only when truly unique.

---

# Atomic Design Mapping

| Layer | Khilona Junction | Examples |
|-------|------------------|----------|
| **Tokens** | `@repo/config` | `joy-500`, `comfort`, `swift` |
| **Atoms** | `@repo/ui/components` | `Button`, `Input`, `Badge` |
| **Molecules** | `@repo/ui/components` + small patterns | `FormInput`, `SearchInput` |
| **Organisms** | `@repo/ui/patterns` + app components | `ProductCard`, `Header` |
| **Templates** | App layouts | `(shop)/layout.tsx` |
| **Pages** | App routes | `page.tsx` |

---

# Design Tokens Mapping

| Concern | Token doc | Component application |
|---------|-----------|----------------------|
| Colour | [05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md) | `bg-joy-500`, `text-surface-ink` |
| Type | [04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md) | `text-product-name`, `font-display` |
| Space | [03_DESIGN_TOKENS.md §4](./03_DESIGN_TOKENS.md#4-spacing-tokens) | `p-comfort`, `gap-breathe` |
| Radius | [03_DESIGN_TOKENS.md §5](./03_DESIGN_TOKENS.md#5-radius-tokens) | `rounded-button`, `rounded-card` |
| Shadow | [03_DESIGN_TOKENS.md §6](./03_DESIGN_TOKENS.md#6-shadow-tokens) | `shadow-soft`, `shadow-lift` |
| Motion | [08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md) | `brandMotion.delight`, presets |

---

# Naming Convention

| Rule | Example |
|------|---------|
| PascalCase components | `ProductCard`, `JourneyTimeline` |
| Railway vocabulary where brand-facing | `ArrivalBoard`, `JourneyTracker` |
| Descriptive not visual | `ProductCard` not `OrangeBox` |
| Radix primitive names preserved | `Dialog`, `Sheet` |
| App prefix only if app-unique | `CheckoutForm` in `apps/web` |

*Full table: [02_BRAND_GUIDELINES.md §28](./02_BRAND_GUIDELINES.md#28-component-naming-engineering)*

---

# Folder Structure

```text
packages/ui/src/
  components/     # primitives (Radix + shadcn-style)
  patterns/       # commerce & marketing compositions
  motion/         # Framer presets
  providers/      # theme
  lib/utils.ts    # cn()

apps/web/components/
  home/           # HeroCarousel, CategoryGrid, …
  products/       # PDP, PLP
  cart/ checkout/ account/ layout/ …

apps/admin/components/
  (admin-specific)
```

---

# Variant Strategy

Use **CVA** (`class-variance-authority`) for variant classes — see `button.tsx`.

| Prop type | Purpose |
|-----------|---------|
| `variant` | Visual intent — `default`, `outline`, `destructive` |
| `size` | `xs`–`xl`, `icon` |
| `asChild` | Polymorphic — Radix `Slot` |
| `loading` | Async state — spinner inline |

**Rule:** Extend variants — don't clone components.

---

# Composition Rules

| Rule | Detail |
|------|--------|
| Max nesting | Card → header → content → footer — no deeper without subcomponent |
| Slot pattern | `CardHeader`, `CardTitle` composition |
| Children | Prefer `children` over `renderX` props |
| Data fetching | Outside `@repo/ui` — pass data as props |
| Icons | Lucide — [02_BRAND_GUIDELINES.md §15](./02_BRAND_GUIDELINES.md#15-iconography) |

---

# Cross-Cutting Concerns

## Accessibility

WCAG 2.1 AA — keyboard, focus, ARIA, 44px touch targets. Radix primitives provide baseline.

## Motion

[08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md) — `usePrefersReducedMotion`, `@repo/ui/motion` presets.

## Responsive Behaviour

Mobile-first — [03_DESIGN_TOKENS.md §13–15](./03_DESIGN_TOKENS.md#13-breakpoints).

## Dark Mode

🟡 Scaffolded — `ThemeProvider`, `ThemeToggle`. Components use semantic CSS vars.

## Performance

Skeleton > spinner; lazy carousels; no layout animation on grids.

## Testing

Storybook (`packages/ui`), visual regression, axe on critical flows.

## Documentation

This file + Storybook stories + inline prop types.

---

# Component Lifecycle

Every component has a **lifecycle stage**. Check stage before using in production.

```text
Draft → Experimental → Beta → Stable → Deprecated → Removed
```

| Stage | Meaning | Production use |
|-------|---------|------------------|
| **Draft** | Design only; not in code | ❌ |
| **Experimental** | Storybook / feature flag | ❌ |
| **Beta** | Shipped; API may change | 🟡 With approval |
| **Stable** | Production-ready | ✅ |
| **Deprecated** | Superseded | 🟡 Migrate — no new usage |
| **Removed** | Deleted | ❌ |

---

# Component Versioning

```text
Component v1 → v2 → Deprecated → Migration Guide → Removed
```

| Component | Version | Status |
|-----------|---------|--------|
| `Button` | v1 | Stable |
| `ProductCard` | v1 | Stable |
| `Dialog` | v1 | Stable |
| `Header` | v1 | Beta (app-level) |

Breaking changes require **migration guide** in this document.

---

# Component Specification Format

Every component in **Appendix D** includes: Lifecycle · Package · Purpose · When to use · When NOT to use · Examples · Accessibility · Motion · Performance · API · Future · Visual example · Related components.

Category sections below are **indexes**; Appendix D is the canonical full registry.

---

# FOUNDATIONS

> **Full specs:** [Appendix D — Foundations](#appendix-d-complete-component-spec-registry)

## Container

| Field | Spec |
|-------|------|
| **Status** | ✅ Tailwind `container mx-auto px-4` |
| **Package** | Layout convention — [03_DESIGN_TOKENS.md §14](./03_DESIGN_TOKENS.md#14-grid-system) |
| **Purpose** | Centre content; max 1400px at `2xl` |
| **Responsive** | `px-4` mobile; container breakpoints |
| **Don't** | Arbitrary `max-w-[1234px]` |

## Grid

| Field | Spec |
|-------|------|
| **Status** | ✅ Tailwind grid |
| **Purpose** | 12-column mental model; `grid-cols-2 md:grid-cols-4` product grids |
| **Tokens** | `gap-4 lg:gap-6`, gutter 24px |
| **Don't** | Float layouts |

## Section

| Field | Spec |
|-------|------|
| **Status** | 🟡 `SectionHeader` pattern; 📋 `Section` wrapper |
| **Package** | `@repo/ui/patterns/section-header` |
| **Purpose** | Vertical rhythm `py-16 md:py-24` |
| **Tokens** | `hero` spacing, `text-section-title` |

## Divider

| Field | Spec |
|-------|------|
| **Status** | ✅ `Separator` |
| **Package** | `@repo/ui/separator` |
| **Variants** | Horizontal / vertical |
| **Railway** | `PlatformDivider` / track divider — 📋 dedicated pattern |

## Spacer

| Field | Spec |
|-------|------|
| **Status** | ✅ Token utilities |
| **Package** | `p-comfort`, `gap-breathe`, Tailwind `space-y-*` |
| **Don't** | Empty `<div height={23}>` |

## Typography

| Field | Spec |
|-------|------|
| **Status** | ✅ [04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md) |
| **Package** | Tailwind `text-*` + `font-display` / `font-sans` |
| **Purpose** | All text roles |

## Icon

| Field | Spec |
|-------|------|
| **Status** | ✅ Lucide React — see [13_ICON_SYSTEM.md](./13_ICON_SYSTEM.md) |
| **Purpose** | UI icons 24px; stroke 1.5–2px |
| **Tokens** | `text-surface-ink`, `text-surface-ink-muted` |
| **Don't** | Train on every row |

## Logo

| Field | Spec |
|-------|------|
| **Status** | ✅ `BrandLogo` |
| **Package** | `@repo/ui/patterns/brand-logo` |
| **Variants** | `full` \| `mark` |
| **Spec** | [06_LOGO_GUIDELINES.md](./06_LOGO_GUIDELINES.md) |

## Illustration

| Field | Spec |
|-------|------|
| **Status** | 🟡 `EmptyStateIllustrated` |
| **Package** | `@repo/ui/patterns/empty-state-illustrated` |
| **Spec** | [09_ILLUSTRATION_SYSTEM.md](./09_ILLUSTRATION_SYSTEM.md) |

---

# INPUTS

## Button — Extended Spec

| | |
|--|--|
| **Lifecycle** | Stable v1 |
| **Package** | `@repo/ui/button` |

**Purpose**  
Primary interactive control for actions — one obvious CTA per viewport.

**When to use**  
Form submit, add to cart, checkout, navigation CTAs, destructive confirmations (with `destructive` variant).

**When NOT to use**  
Navigation between pages (use `Link`); toggles (use `Switch`); icon-only without `aria-label`; multiple primary buttons in one viewport.

**Examples**  
"Add to bag" on PDP; "Pay securely" checkout; "Continue" in wizard; ghost "Continue shopping" secondary.

**Accessibility**  
`focus-visible:ring-2`; default size `h-11` = 44px touch target; `disabled` + `loading` states; sentence-case labels — [02_BRAND_GUIDELINES.md §7](./02_BRAND_GUIDELINES.md#7-writing-guidelines).

**Motion**  
`buttonPress` scale 0.98 — [08_MOTION_SYSTEM.md §11](./08_MOTION_SYSTEM.md#11-button-animation); no bounce.

**Performance**  
No layout thrash; `loading` shows inline `Spinner` — no full-page block.

**API**  
`variant`: `default` \| `destructive` \| `success` \| `warning` \| `outline` \| `secondary` \| `ghost` \| `link` · `size`: `xs`–`xl` \| `icon` · `loading` · `asChild`

**Future**  
Railway-themed `journey` variant for tracking CTAs — Experimental.

**Visual example**  
Storybook: `packages/ui/src/components/button.stories.tsx` · Figma: `Components / Button` — [12_FIGMA_SYSTEM.md](./12_FIGMA_SYSTEM.md)

**Related components**  
`FormInput`, `Dialog` (actions), `Sheet`, `ProductCard` (quick add)

---

> Remaining **INPUTS** — full specs in [Appendix D → Inputs](#inputs-1).

---

# NAVIGATION

## Header

| Field | Spec |
|-------|------|
| **Status** | ✅ |
| **Package** | `apps/web/components/layout/Header.tsx` |
| **Contains** | `BrandLogo`, nav, search, cart, `ProfileMenu` |
| **Tokens** | Glass optional — `blur` + `border/60` |
| **Motion** | Sticky `z-sticky` — [03_DESIGN_TOKENS.md §12](./03_DESIGN_TOKENS.md#12-z-index-tokens) |

## Navbar

| Field | Spec |
|-------|------|
| **Status** | 🟡 Inside Header |
| **Typography** | `text-sm font-medium` — [04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md) |

## Mega Menu

| Field | Spec |
|-------|------|
| **Status** | 📋 |
| **Motion** | Fade + 8px slide — [08_MOTION_SYSTEM.md §14](./08_MOTION_SYSTEM.md#14-mega-menu-animation) |
| **IA** | [02_BRAND_GUIDELINES.md §26](./02_BRAND_GUIDELINES.md#26-information-architecture--navigation-philosophy) |

## Drawer

| Field | Spec |
|-------|------|
| **Status** | ✅ `Sheet` |
| **Package** | `@repo/ui/sheet` |
| **Motion** | Carriage slide — [08_MOTION_SYSTEM.md §15](./08_MOTION_SYSTEM.md#15-drawer-animation) |

## Sidebar

| Field | Spec |
|-------|------|
| **Status** | 🟡 `AccountSidebar`, admin layout |
| **Surface** | `surface-mist` |

## Bottom Navigation

| Field | Spec |
|-------|------|
| **Status** | 📋 Mobile app / future |
| **Touch** | 44px targets |

## Breadcrumb

| Field | Spec |
|-------|------|
| **Status** | 📋 |
| **SEO** | Schema + visible — [VISION.md §36](./VISION.md#36-seo-philosophy) |

## Pagination

| Field | Spec |
|-------|------|
| **Status** | 📋 PLP |

## Tabs

| Field | Spec |
|-------|------|
| **Status** | ✅ `@repo/ui/tabs` |
| **Use** | PDP `ProductTabs` |

## Command Palette

| Field | Spec |
|-------|------|
| **Status** | 🟡 `SearchCommand` |

## Railway Navigation

| Field | Spec |
|-------|------|
| **Status** | 📋 |
| **Purpose** | Platform labels, journey nav copy |
| **Spec** | [02_BRAND_GUIDELINES.md §21](./02_BRAND_GUIDELINES.md#21-railway-design-language) — grammar not decoration |

---

# FEEDBACK

## Toast

| Field | Spec |
|-------|------|
| **Status** | ✅ `Sonner` |
| **Package** | `@repo/ui/sonner` |
| **Motion** | [08_MOTION_SYSTEM.md §17](./08_MOTION_SYSTEM.md#17-toast-animation) |

## Alert

| Field | Spec |
|-------|------|
| **Status** | ✅ `@repo/ui/alert` |
| **Variants** | info, success, warning, error — semantic colours [05_COLOR_SYSTEM.md §4](./05_COLOR_SYSTEM.md#4-semantic-colors) |

## Banner

| Field | Spec |
|-------|------|
| **Status** | ✅ `AnnouncementBar` |
| **Package** | `@repo/ui/patterns/announcement-bar` · `AnnouncementBarClient` |

## Modal / Dialog

| Field | Spec |
|-------|------|
| **Status** | ✅ `Dialog` |
| **Package** | `@repo/ui/dialog` |
| **Motion** | Scale 0.98→1 — [08_MOTION_SYSTEM.md §16](./08_MOTION_SYSTEM.md#16-modal-animation) |
| **A11y** | Focus trap; Radix |

## Progress

| Field | Spec |
|-------|------|
| **Status** | ✅ `@repo/ui/progress` |
| **Railway** | Track fill metaphor |

## Skeleton

| Field | Spec |
|-------|------|
| **Status** | ✅ `@repo/ui/skeleton` |
| **Prefer** | Over spinner for content — [08_MOTION_SYSTEM.md §19](./08_MOTION_SYSTEM.md#19-skeleton-loading) |

## Loading

| Field | Spec |
|-------|------|
| **Status** | ✅ `@repo/ui/loading` |
| **Package** | Also `LoadingSkeleton` in web |

## Spinner

| Field | Spec |
|-------|------|
| **Status** | ✅ `@repo/ui/spinner` |
| **Use** | Inline button loading only |

## Tooltip

| Field | Spec |
|-------|------|
| **Status** | ✅ `@repo/ui/tooltip` |
| **Motion** | 150ms — [08_MOTION_SYSTEM.md §18](./08_MOTION_SYSTEM.md#18-tooltip-animation) |

## Popover

| Field | Spec |
|-------|------|
| **Status** | ✅ `@repo/ui/popover` |

## Confirmation

| Field | Spec |
|-------|------|
| **Status** | 🟡 Alert Dialog via Radix — wire pattern |
| **Use** | Destructive actions |

## EmptyState

| Field | Spec |
|-------|------|
| **Status** | ✅ `@repo/ui/empty-state` · `empty-state-illustrated` |
| **Illustration** | [09_ILLUSTRATION_SYSTEM.md](./09_ILLUSTRATION_SYSTEM.md) |

---

# ECOMMERCE

## ProductCard

| Field | Spec |
|-------|------|
| **Status** | ✅ |
| **Package** | `@repo/ui/patterns/product-card` · `apps/web/.../ProductCard.tsx` |
| **Purpose** | PLP grid tile |
| **Tokens** | `text-product-name`, `text-price`, `shadow-soft` → `lift` |
| **Motion** | `productCardHover`, `productImageHover` — [08_MOTION_SYSTEM.md §12](./08_MOTION_SYSTEM.md#12-card-animation) |
| **Photo** | [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md) 1:1 |
| **Don't** | Mascot on card |

## ProductGallery

| Field | Spec |
|-------|------|
| **Status** | ✅ `apps/web/.../ProductGallery.tsx` |
| **Purpose** | PDP images + zoom |
| **Motion** | Swipe mobile; crossfade desktop |

## Price

| Field | Spec |
|-------|------|
| **Status** | 🟡 `ProductPricing`, `text-price` utility |
| **Tokens** | `joy-700`, `price-compare`, `discount` |

## Badge

| Field | Spec |
|-------|------|
| **Status** | ✅ `@repo/ui/badge` |
| **Use** | New, sale, exclusive — one per card max |

## DiscountBadge / StockBadge / SignalBadge

| Field | Spec |
|-------|------|
| **Status** | 🟡 Via `Badge` variants |
| **Colours** | `sunrise` promo, `forest` in stock, `ember` OOS — [05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md) |
| **Railway** | `SignalBadge` = status signal |

## Rating (display)

| Field | Spec |
|-------|------|
| **Status** | ✅ `RatingStars` · `ReviewRatingSummary` |

## Wishlist

| Field | Spec |
|-------|------|
| **Status** | 🟡 `WishlistCard`, `WishlistGrid` |
| **Motion** | `wishlistHeart` — [08_MOTION_SYSTEM.md §24](./08_MOTION_SYSTEM.md#24-micro-interactions) |

## Quick Add

| Field | Spec |
|-------|------|
| **Status** | 🟡 `product-quick-view` pattern |
| **Motion** | Fade in on card hover |

## Quantity

| Field | Spec |
|-------|------|
| **Status** | 📋 Stepper on PDP/cart |

## Compare

| Field | Spec |
|-------|------|
| **Status** | 🟡 `CompareDrawer`, `CompareTable` |
| **Package** | `apps/web/components/compare/*` |

## Recently Viewed

| Field | Spec |
|-------|------|
| **Status** | 📋 |
| **Layout** | Horizontal carousel |

## VariantSelector

| Field | Spec |
|-------|------|
| **Status** | 🟡 PDP variant UI |
| **A11y** | Radio group pattern |

## ImageZoom

| Field | Spec |
|-------|------|
| **Status** | 🟡 PDP gallery |
| **Photo** | High-res variant — [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md) |

## 360 Viewer

| Field | Spec |
|-------|------|
| **Status** | 📋 Architecture ready — [VISION.md §35](./VISION.md#35-media-philosophy) |

## ProductCarousel

| Field | Spec |
|-------|------|
| **Status** | ✅ `Carousel` |
| **Package** | `@repo/ui/carousel` · `RecommendationCarousel`, `TestimonialsCarousel` |

## RecommendationCard

| Field | Spec |
|-------|------|
| **Status** | 🟡 Extends ProductCard |

## BrandCard / CollectionCard / CategoryCard

| Field | Spec |
|-------|------|
| **Status** | ✅ patterns |
| **Package** | `collection-card`, `category-card` |
| **Naming** | [02_BRAND_GUIDELINES.md §28](./02_BRAND_GUIDELINES.md#28-component-naming-engineering) |

## GiftCard / CouponCard

| Field | Spec |
|-------|------|
| **Status** | 📋 |
| **Railway** | `TicketInput` for coupons — [02_BRAND_GUIDELINES.md §21](./02_BRAND_GUIDELINES.md#21-railway-design-language) |

---

# LAYOUT (Storefront)

## HeroSection / HeroCarousel / HeroBanner

| Field | Spec |
|-------|------|
| **Status** | ✅ |
| **Package** | `apps/web/components/home/HeroCarousel.tsx`, `HeroBanner.tsx` |
| **Rules** | Max 4 objects — [02_BRAND_GUIDELINES.md §29](./02_BRAND_GUIDELINES.md#29-homepage-philosophy) |
| **Motion** | One hero animation — [08_MOTION_SYSTEM.md §8](./08_MOTION_SYSTEM.md#8-hero-animation) |

## TrustSection / TrustBar

| Field | Spec |
|-------|------|
| **Status** | 🟡 `WhyKhilona`, `CartTrustStrip`, `ProductTrustStrip` |
| **Purpose** | Safety, returns, authenticity |

## FeatureGrid

| Field | Spec |
|-------|------|
| **Status** | 🟡 `FeaturedCategories`, `CategoryGrid` |

## NewsletterSection

| Field | Spec |
|-------|------|
| **Status** | 📋 |
| **Typography** | `section-title` + `body-md` |

## Footer

| Field | Spec |
|-------|------|
| **Status** | ✅ `apps/web/components/layout/Footer.tsx` |
| **Typography** | [04_TYPOGRAPHY.md §3](./04_TYPOGRAPHY.md#3-type-scale) footer roles |

## AnnouncementBar

| Field | Spec |
|-------|------|
| **Status** | ✅ `@repo/ui/patterns/announcement-bar` |

## PlatformDivider / RailwayTrackDivider

| Field | Spec |
|-------|------|
| **Status** | 📋 |
| **Spec** | [02_BRAND_GUIDELINES.md §19](./02_BRAND_GUIDELINES.md#19-shapes--patterns) — track line 1–2px |
| **Motion** | Track draw on scroll — [08_MOTION_SYSTEM.md §23](./08_MOTION_SYSTEM.md#23-railway-animation) |

## StationBanner / CollectionBanner

| Field | Spec |
|-------|------|
| **Status** | 🟡 Editorial banners — 📋 unified pattern |
| **Photo** | [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md) |

## JourneyTimeline

| Field | Spec |
|-------|------|
| **Status** | 🟡 `OrderTimeline`, `OrderTimelineAnimated` |
| **Purpose** | Order tracking — station stops |
| **Railway** | Journey metaphor |

## BrandShowcase / ReviewCarousel / FAQ

| Field | Spec |
|-------|------|
| **Status** | 🟡 `TestimonialsCarousel` · 📋 FAQ accordion |

## PlatformGrid / ArrivalBoard / EditorPicks / TrendingNow

| Field | Spec |
|-------|------|
| **Status** | 🟡 `ProductRails`, `FeaturedCollections`, `ShopByAge` |
| **Naming** | [02_BRAND_GUIDELINES.md §27](./02_BRAND_GUIDELINES.md#27-naming-conventions) |

---

# ACCOUNT

| Component | Status | Package / location |
|-----------|--------|------------------|
| **ProfileCard** | 🟡 | `AccountDashboard` |
| **AddressCard** | 🟡 | `AddressForm` |
| **OrderCard** | ✅ | `OrderShipmentCard` |
| **Invoice** | 🟡 | `OrderInvoiceButton` |
| **Timeline** | ✅ | `OrderTimeline*` |
| **Notifications** | 🟡 | `NotificationCenter`, `NotificationDrawer` |
| **Settings** | 🟡 | `SecuritySettings`, `ActiveSessions` |

**Typography:** Functional — [04_TYPOGRAPHY.md §10 Account](./04_TYPOGRAPHY.md#10-typography-hierarchy)

**Checkout:** No mascot — [07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md)

---

# ADMIN

| Component | Status | Package |
|-----------|--------|---------|
| **Dashboard Cards** | ✅ | `@repo/ui/stat-card` |
| **Tables** | ✅ | `@repo/ui/data-table` |
| **Charts** | ✅ | `@repo/ui/charts` |
| **Analytics Cards** | 🟡 | stat-card composition |
| **Filters** | 🟡 | page-level |
| **Search** | 🟡 | admin search |
| **Data Grid** | ✅ | data-table + virtual |
| **Command Bar** | 📋 | bulk toolbar |
| **Bulk Actions** | 📋 | |

**Density:** One step denser than storefront — [04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md)

---

# SELLER (Future)

| Component | Status | Notes |
|-----------|--------|-------|
| **InventoryTable** | 📋 | Extends data-table |
| **StockCards** | 📋 | signal colours |
| **Orders** | 📋 | Reuse OrderCard patterns |
| **ShipmentTimeline** | 📋 | JourneyTimeline variant |
| **MediaManager** | 📋 | FileUpload + R2 — [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md) |
| **Analytics** | 📋 | charts |

---

# Shared Primitives Reference

| Component | Export | Radix / base |
|-----------|--------|--------------|
| Avatar | `@repo/ui/avatar` | Radix Avatar |
| Card | `@repo/ui/card` | Composition |
| GlassCard | `@repo/ui/glass-card` | Card + blur |
| DropdownMenu | `@repo/ui/dropdown-menu` | Radix |
| ImageFrame | `@repo/ui/patterns/image-frame` | Photo frame |
| ReviewCard | `@repo/ui/patterns/review-card` | UGC display |
| ScrollProgress | `@repo/ui/patterns/scroll-progress` | Journey scroll |
| ThemeProvider | `@repo/ui/theme-provider` | next-themes |
| ThemeToggle | `@repo/ui/theme-toggle` | Dark mode |
| PageHeader | `apps/web/.../PageHeader.tsx` | Title + actions |

---

# Props Philosophy

| Guideline | Detail |
|-----------|--------|
| **Explicit props** | `variant`, `size`, `disabled`, `loading` |
| **No className soup** | Extend via `cn()` + CVA |
| **Controlled vs uncontrolled** | Document per input — Radix patterns |
| **Server components** | Mark `'use client'` only where needed |
| **Data** | Fetch in app layer; pass serializable props |

---

# Performance Notes (Global)

| Pattern | Rule |
|---------|------|
| Carousels | Embla — lazy off-screen slides |
| Images | `next/image` or optimized img + CDN |
| Motion | Route-level framer import |
| Tables | Virtualize >100 rows — `@tanstack/react-virtual` |
| Modals | Lazy mount on open |

*Budgets: [VISION.md §34](./VISION.md#34-performance-philosophy--budget)*

---

# Testing Checklist (Per Component)

| # | Check |
|---|-------|
| 1 | Keyboard navigable |
| 2 | Focus visible |
| 3 | Screen reader label |
| 4 | Touch target ≥44px (storefront) |
| 5 | Responsive breakpoints |
| 6 | Reduced motion |
| 7 | Token-only styling |
| 8 | Storybook story exists |
| 9 | axe clean on variant matrix |

---

# Implementation Roadmap

| Priority | Component | Reason |
|----------|-----------|--------|
| P0 | JourneyTracker unified | Order tracking brand moment |
| P0 | Breadcrumb + schema | SEO — [VISION.md §36](./VISION.md#36-seo-philosophy) |
| P1 | Mega Menu | IA depth |
| P1 | RailwayTrackDivider | Homepage grammar |
| P1 | TicketInput / CouponCard | Railway coupon UX |
| P2 | FAB mobile | PDP add-to-cart |
| P2 | 360 viewer | Collector PDP |
| P3 | Seller panel kit | Marketplace future |

---

# Governance

| Change | Process |
|--------|---------|
| New primitive | Add to `@repo/ui`, Storybook, this doc |
| New pattern | Design review + token audit |
| App-only component | Justify why not in `@repo/ui` |
| Breaking prop change | Major version + migration |

**Owners:** `@repo/ui` — design system team.

---

# Versioning

| Version | Scope |
|---------|-------|
| **1.0** | Inventory aligned to current `@repo/ui` exports |
| **Minor** | New components documented + shipped |
| **Major** | Breaking API or token renames |

Sync this document when `packages/ui/package.json` exports change.

---

# Anti-Patterns

| Anti-pattern | Correct approach |
|--------------|------------------|
| Copy-paste button markup | `import { Button }` |
| `ProductCardV2` | Extend `ProductCard` variants |
| Inline hex colours | Token utilities |
| Page-specific shadows | `shadow-soft` / `lift` |
| Spinner for whole page | Skeleton layout |
| Train icon on every nav item | Lucide — [02_BRAND_GUIDELINES.md §15](./02_BRAND_GUIDELINES.md#15-iconography) |
| Mascot in checkout | Trust UI only |

---

## Appendix A: `@repo/ui` Export Index

*From `packages/ui/package.json` — canonical import paths.*

| Export | Path |
|--------|------|
| `./button` | components |
| `./patterns/product-card` | patterns |
| `./patterns/brand-logo` | patterns |
| `./motion` | motion presets |
| *(full list)* | See package.json `exports` |

## Appendix B: Storefront Component Map

| Area | Key files |
|------|-----------|
| Home | `home/HeroCarousel`, `CategoryGrid`, `ProductRails`, `FeaturedCollections` |
| PDP | `products/pdp/*`, `ProductDetailView` |
| Cart / Checkout | `cart/*`, `checkout/*` |
| Account | `account/*` |
| Layout | `layout/Header`, `Footer` |

---

## Appendix D: Complete Component Spec Registry

Canonical specs for **every component**. Body sections above are category indexes.

### Spec block template

Each entry follows: **Purpose** · **When to use** · **When NOT to use** · **Examples** · **Accessibility** · **Motion** · **Performance** · **API** · **Future** · **Visual** · **Related**

---

### Foundations

#### Container
**Lifecycle:** Stable · **Package:** Tailwind convention  
**Purpose:** Centre page content, max 1400px. **When to use:** All storefront pages. **When NOT to use:** Full-bleed hero inner content without padding override. **Examples:** `container mx-auto px-4`. **A11y:** Landmark `main` inside. **Motion:** N/A. **Performance:** N/A. **API:** Tailwind `container`. **Future:** `Container` primitive wrapper. **Visual:** Figma Layout / Container. **Related:** Grid, Section.

#### Grid
**Lifecycle:** Stable · **Package:** Tailwind  
**Purpose:** Responsive columns for PLP, homepage. **When to use:** Product grids, card layouts. **When NOT to use:** Single-column forms. **Examples:** `grid-cols-2 md:grid-cols-4 gap-4`. **A11y:** DOM order = reading order. **Motion:** Stagger children optional. **Performance:** Virtualize 100+ cells. **API:** Tailwind grid. **Future:** `ProductGrid` primitive. **Visual:** Figma Layout / Grid. **Related:** ProductCard, Container.

#### Section / SectionHeader
**Lifecycle:** Beta · **Package:** `@repo/ui/patterns/section-header`  
**Purpose:** Vertical section rhythm + title. **When to use:** Homepage blocks. **When NOT to use:** Inside cards. **Examples:** "New Arrivals" + rail. **A11y:** `h2` for section title. **Motion:** Fade-up on enter. **Performance:** N/A. **API:** `title`, `description`, `action`. **Future:** `Section` wrapper. **Visual:** Storybook section-header. **Related:** ArrivalBoard, PlatformGrid.

#### Divider / Separator
**Lifecycle:** Stable · **Package:** `@repo/ui/separator`  
**Purpose:** Visual separation. **When to use:** Form sections, card footers. **When NOT to use:** Between every list item. **Examples:** Horizontal rule in footer. **A11y:** `role="separator"`. **Motion:** N/A. **Performance:** N/A. **API:** `orientation`. **Future:** `RailwayTrackDivider`. **Visual:** Figma / Separator. **Related:** PlatformDivider.

#### Typography / Icon / Logo / Illustration
**Lifecycle:** Stable · **Packages:** [04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md), [13_ICON_SYSTEM.md](./13_ICON_SYSTEM.md), `@repo/ui/patterns/brand-logo`, `@repo/ui/patterns/empty-state-illustrated`  
**Purpose:** Foundational visual elements. **When NOT to use:** Logo as icon; emoji as icons. **Related:** All components.

---

### Inputs

#### Input
**Lifecycle:** Stable v1 · **Package:** `@repo/ui/input`  
**Purpose:** Single-line text entry. **When to use:** Names, search, quantities. **When NOT to use:** Multi-line (Textarea); selection (Select). **Examples:** Email checkout field. **A11y:** Paired `Label`; `aria-invalid`; 16px min mobile. **Motion:** Focus ring 150ms. **Performance:** N/A. **API:** standard input props + `className`. **Future:** Floating label variant. **Visual:** Figma Input. **Related:** FormInput, Label.

#### Dialog
**Lifecycle:** Stable v1 · **Package:** `@repo/ui/dialog`  
**Purpose:** Modal focus trap for decisions. **When to use:** Confirmations, quick views. **When NOT to use:** Full-page navigation; checkout flow. **Examples:** Delete address confirm. **A11y:** Radix focus trap; Esc close. **Motion:** Scale 0.98→1, 200ms. **Performance:** Lazy mount. **API:** `DialogTrigger`, `Content`, `Header`. **Future:** Railway-themed success modal. **Visual:** Figma Dialog. **Related:** Sheet, Alert.

#### ProductCard
**Lifecycle:** Stable v1 · **Package:** `@repo/ui/patterns/product-card`  
**Purpose:** PLP commerce tile. **When to use:** Grids, carousels, recommendations. **When NOT to use:** PDP full detail; with mascot art. **Examples:** Category PLP 2-col mobile. **A11y:** Link wraps image+title; price in text. **Motion:** `productCardHover`, image scale 1.04. **Performance:** Lazy images; [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md). **API:** `product`, `onAddToCart`, `showWishlist`. **Future:** Quick add v2. **Visual:** `product-card.stories.tsx`. **Related:** Badge, Price, ImageFrame, Carousel.

#### FormInput · SearchInput · Select · Checkbox · Switch · Textarea · FileUpload · RatingStars
**Lifecycle:** Stable (except OTP/Combobox 📋) · **Packages:** `@repo/ui/*`  
**Purpose:** Form and filter controls. **When NOT to use:** Custom unstyled inputs per page. **A11y:** Labels, errors, keyboard. **Motion:** Focus rings per [08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md). **Related:** Button, Form patterns.

#### FAB · OTP · Combobox · Slider · DatePicker · TagInput
**Lifecycle:** Draft / 📋 Planned  
**Purpose:** Specialized inputs. **Future:** P1–P2 roadmap. **Related:** Input, Select.

---

### Navigation

#### Header
**Lifecycle:** Beta v1 · **Package:** `apps/web/components/layout/Header.tsx`  
**Purpose:** Global wayfinding. **When to use:** Storefront all pages. **When NOT to use:** Checkout minimal header variant only. **Examples:** Logo + search + cart. **A11y:** `nav` landmark; skip link. **Motion:** Sticky z-1100. **Performance:** No layout shift — fixed height. **API:** Composed — extract primitives later. **Future:** Split into `Navbar`, `HeaderShell`. **Visual:** Figma Header. **Related:** BrandLogo, SearchInput, Sheet (mobile nav).

#### Sheet (Drawer)
**Lifecycle:** Stable · **Package:** `@repo/ui/sheet`  
**Purpose:** Side panel — cart, filters, mobile nav. **When to use:** Secondary flows overlaying page. **When NOT to use:** Primary page content. **Examples:** Cart drawer. **A11y:** Focus trap. **Motion:** Carriage slide 250ms. **Related:** Dialog, Header.

#### MegaMenu · Breadcrumb · BottomNavigation · RailwayNavigation · Pagination
**Lifecycle:** Experimental / 📋  
**Purpose:** IA depth, SEO, mobile app. **Future:** P0 Breadcrumb — [VISION.md §36](./VISION.md#36-seo-philosophy). **Related:** Header, Tabs.

---

### Feedback

#### Toast (Sonner) · Alert · AnnouncementBar · Skeleton · Spinner · Tooltip · Popover · EmptyState
**Lifecycle:** Stable  
**Packages:** `@repo/ui/sonner`, `alert`, `patterns/announcement-bar`, `skeleton`, `spinner`, `tooltip`, `popover`, `empty-state`, `empty-state-illustrated`  
**Purpose:** System feedback and zero states. **When NOT to use:** Spinner for full page (use Skeleton). **EmptyState:** Pair with [09_ILLUSTRATION_SYSTEM.md](./09_ILLUSTRATION_SYSTEM.md). **Related:** Button, Dialog.

#### Progress
**Lifecycle:** Stable · **Package:** `@repo/ui/progress`  
**Purpose:** Determinate loading; order track fill. **Motion:** Track draw metaphor. **Related:** JourneyTimeline.

---

### Ecommerce

#### ProductGallery · ProductPricing · Badge · Wishlist · Compare · Carousel · CategoryCard · CollectionCard
**Lifecycle:** ✅ / 🟡 — see packages  
**Purpose:** PDP and discovery commerce. **Photo:** [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md). **Motion:** [08_MOTION_SYSTEM.md §12](./08_MOTION_SYSTEM.md#12-card-animation). **Related:** ProductCard, ImageFrame.

#### JourneyTimeline / JourneyTracker
**Lifecycle:** Beta · **Package:** `OrderTimeline`, `OrderTimelineAnimated`  
**Purpose:** Order tracking — station stops. **When to use:** Account order detail, emails. **When NOT to use:** Pre-purchase. **Future:** Unified `JourneyTracker` in `@repo/ui` P0. **Related:** Progress, SignalBadge.

#### TicketInput · CouponCard · GiftCard · 360Viewer · QuickAdd
**Lifecycle:** 📋 Experimental  
**Purpose:** Railway coupon UX, premium PDP. **Related:** Input, Cart.

---

### Layout (Storefront)

#### HeroSection / HeroCarousel / HeroBanner
**Lifecycle:** Stable · **apps/web/components/home/** — HeroCarousel, HeroBanner
**Purpose:** Homepage hero. **When NOT to use:** >4 visual objects. **Related:** [02_BRAND_GUIDELINES.md §29](./02_BRAND_GUIDELINES.md#29-homepage-philosophy), Carousel, Button.

#### TrustBar · Footer · NewsletterSection · PlatformDivider · FAQ · ReviewCarousel
**Lifecycle:** 🟡 / 📋  
**Purpose:** Homepage + global layout. **Related:** AnnouncementBar, SectionHeader.

---

### Account · Admin · Seller

| Component group | Lifecycle | Package | Notes |
|-----------------|-----------|---------|-------|
| OrderCard, Timeline, AddressForm | Beta | `apps/web/account/*` | Functional typography |
| StatCard, DataTable, Charts | Stable | `@repo/ui/*` | Admin density |
| Seller inventory | Draft | 📋 future | Extends DataTable |

---

*For components not listed in detail above, match the **Inputs** and **ProductCard** spec depth when promoting from Beta → Stable.*

---

*Khilona Junction Component Library v1.1 — implementation foundation for `@repo/ui` and storefront.*
