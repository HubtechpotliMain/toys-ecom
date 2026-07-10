# Khilona Junction — Responsive Design System

**Official Viewport Adaptation & Multi-Device Standards**

*Version 1.1*

---

## Document Authority

| Document | Role |
|----------|------|
| **[VISION.md](./VISION.md)** | Mobile-first commerce (§32), performance (§34) |
| **[03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md)** | Breakpoints, grid, spacing |
| **[04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md)** | Fluid type, responsive scale |
| **[09_ILLUSTRATION_SYSTEM.md](./09_ILLUSTRATION_SYSTEM.md)** | Illustration sizing |
| **[10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md)** | `srcset`, `sizes` |
| **[14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md)** | Page structure per breakpoint |
| **[16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md)** | Touch, focus, reduced motion |
| **15_RESPONSIVE_SYSTEM.md** (this document) | **Complete responsive system** |

**Rules:**

1. Breakpoint values — [03_DESIGN_TOKENS.md §13](./03_DESIGN_TOKENS.md#13-breakpoints). Never invent breakpoints.
2. Layout structure — [14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md).
3. Accessibility is non-negotiable — [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md).

**Audience:** Designers, developers, AI agents.

---

# Responsive Philosophy

India's premium toy destination must feel **native on a ₹15,000 Android phone** and **elevated on a 27" monitor** — same brand, adapted density.

| We optimize for | We do not |
|-----------------|-----------|
| Mobile-first structure | Desktop-first shrink |
| Touch + thumb zones | Hover-only interactions |
| Performance on 4G | Pixel-perfect on one device |
| Progressive enhancement | Separate mobile site |

**Designer note:** Design at **375px** first, then enhance at `md`, `lg`, `xl`.

**Engineering note:** Tailwind mobile-first — unprefixed = mobile; `md:` = tablet+.

**AI note:** Default classes are mobile; add breakpoint prefixes only when layout must change.

---

# Mobile-First Principles

| # | Principle | Implementation |
|---|-----------|----------------|
| 1 | **Structure first** | Single column → multi-column |
| 2 | **Content priority** | Same DOM order; CSS reorder sparingly |
| 3 | **Touch before hover** | 44px targets — [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md) |
| 4 | **Performance budget** | Fewer images, smaller payloads on mobile |
| 5 | **No separate URLs** | One responsive site — no `m.` subdomain |

---

# Desktop Enhancement

Desktop adds **density and peripheral navigation** — not different features.

| Mobile | Desktop enhancement |
|--------|---------------------|
| Drawer nav | Horizontal mega menu |
| 2-col product grid | 4-col grid |
| Bottom sticky buy bar | Side sticky buy box |
| Sheet filters | Sidebar filters (future) |
| Swipe carousel | Arrow controls + hover pause |

---

# Breakpoint Strategy

> **Source of truth:** `packages/config/tokens/breakpoints.ts` — [03_DESIGN_TOKENS.md §13](./03_DESIGN_TOKENS.md#13-breakpoints)

| Token | Min width | Role |
|-------|-----------|------|
| *(default)* | 0 | Mobile |
| `sm` | 640px | Large mobile landscape |
| `md` | 768px | Tablet portrait |
| `lg` | 1024px | Laptop — nav expansion |
| `xl` | 1280px | Desktop density |
| `2xl` | 1536px | Ultra-wide — content caps at 1400px |

**Rule:** Use **5 breakpoints max** for any single component. Prefer fluid values where possible — [04_TYPOGRAPHY.md §5](./04_TYPOGRAPHY.md#5-fluid-typography).

---

# Viewport Categories

| Category | Range | Typical device | Design priority |
|----------|-------|----------------|-----------------|
| **Small mobile** | 320–374px | Budget Android | Test — don't design here first |
| **Mobile** | 375–639px | iPhone SE, standard phones | **Primary design canvas** |
| **Large mobile** | 640–767px | Plus phones, landscape phone | 2-col grids start |
| **Tablet** | 768–1023px | iPad, Android tablet | 3-col grids, drawer → partial nav |
| **Laptop** | 1024–1279px | 13" MacBook | Full nav, PDP split |
| **Desktop** | 1280–1535px | External monitor | Max commerce density |
| **Large desktop** | 1536px+ | Ultra-wide | Content contained — no stretch |
| **Ultra wide** | 1920px+ | 4K | Margins grow; content 1400px max |

---

# Responsive Containers

| Breakpoint | Container max |
|------------|---------------|
| `sm` | 640px |
| `md` | 768px |
| `lg` | 1024px |
| `xl` | 1280px |
| `2xl` | **1400px** |

Pattern: `container mx-auto px-4` — [14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md#container--max-widths).

---

# Responsive Grid

| Context | Mobile | `md` | `lg` | `xl` |
|---------|--------|------|------|------|
| Product grid | 2 col | 3 col | 4 col | 4 col |
| Platform grid | 1 col | 2 col | 3 col | 4 col |
| Trust features | 1 col | 3 col | 3 col | 3 col |
| Footer | 1 col | 2 col | 4 col | 4 col |
| PDP | stack | stack | 7+5 | 7+5 |

Gutter: `gap-4 lg:gap-6` — [03_DESIGN_TOKENS.md §14](./03_DESIGN_TOKENS.md#14-grid-system).

---

# Responsive Typography

> **Full spec:** [04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md)

| Element | Mobile | Desktop |
|---------|--------|---------|
| Hero H1 | Fluid `clamp` | Fluid `clamp` |
| Section title | `text-2xl` | `text-3xl` |
| Body | 16px min | 16px |
| Product title | `text-sm` | `text-base` |
| Price | `text-lg` | `text-xl` |

**Rule:** Never below 16px body on mobile. Inputs 16px+ to prevent iOS zoom.

---

# Responsive Components

## Navigation

| Viewport | Pattern |
|----------|---------|
| `< lg` | Hamburger → Sheet drawer |
| `≥ lg` | Horizontal links + mega menu |

## Mega Menu

| Viewport | Pattern |
|----------|---------|
| `≥ lg` | Full-width panel, multi-column |
| `< lg` | Not used — accordion in drawer |

## Drawer / Sheet

| Viewport | Use |
|----------|-----|
| Mobile | Nav, filters, cart preview |
| Desktop | Filters optional; prefer sidebar |

## Cards

| Viewport | Behaviour |
|----------|-----------|
| Mobile | 2-col; image 1:1 |
| Desktop | 4-col; hover lift optional |

## Tables (Admin)

| Viewport | Behaviour |
|----------|-----------|
| Mobile | Card stack or horizontal scroll with sticky first col |
| Desktop | Full table |

## Forms

| Viewport | Behaviour |
|----------|-----------|
| Mobile | Single column; full-width inputs |
| Desktop | 2-col for name fields only |

## Hero

| Viewport | Behaviour |
|----------|-----------|
| Mobile | 4:5 or 16:9; text below or overlay with scrim |
| Desktop | 16:9; text left or centre |

## Carousel

| Viewport | Behaviour |
|----------|-----------|
| Mobile | Swipe; 1.2 slides peek optional |
| Desktop | 3–4 visible; arrows |

## Footer

| Viewport | Columns |
|----------|---------|
| Mobile | Accordion sections |
| Desktop | 4 columns |

## Search

| Viewport | Behaviour |
|----------|-----------|
| Mobile | Icon → full-screen overlay |
| Desktop | Inline expand or command palette |

## Filters

| Viewport | Behaviour |
|----------|-----------|
| Mobile | Sheet from bottom |
| Desktop | Left sidebar 240–280px |

## Sidebar (Account / Admin)

| Viewport | Behaviour |
|----------|-----------|
| Mobile | Hidden; menu to navigate |
| `≥ lg` | Fixed 240px sidebar |

---

# Responsive Images

> **Full spec:** [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md)

| Rule | Detail |
|------|--------|
| `srcset` | 3+ widths per asset |
| `sizes` | Match layout breakpoints |
| Format | AVIF → WebP → JPEG |
| Hero | `priority` + eager |
| Below fold | `loading="lazy"` |
| PDP | Pinch zoom on mobile |

---

# Responsive Illustrations

> **Full spec:** [09_ILLUSTRATION_SYSTEM.md](./09_ILLUSTRATION_SYSTEM.md)

| Viewport | Rule |
|----------|------|
| Mobile | Simpler compositions; smaller file weight |
| Desktop | Full detail allowed |
| Empty states | Max 200px height mobile |

---

# Touch Targets

| Requirement | Value |
|-------------|-------|
| Minimum | **44×44px** |
| Spacing between | 8px minimum |
| Primary CTA | Full width mobile optional |

*Accessibility: [16_ACCESSIBILITY_SYSTEM.md §Touch Targets](./16_ACCESSIBILITY_SYSTEM.md#touch-targets)*

---

# Spacing & Density

| Viewport | Density |
|----------|---------|
| Mobile | Comfortable — fewer items per row |
| Tablet | Medium |
| Desktop | Higher — never cramped |

Section padding: `py-16 md:py-24` — [14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md#section-rhythm).

---

# Mobile Gestures

| Gesture | Use | Avoid |
|---------|-----|-------|
| Swipe | Carousels, PDP gallery | Page navigation |
| Pull to refresh | **No** | — |
| Long press | Context menu admin only | Consumer UI |
| Pinch zoom | PDP images only | — |

---

# Safe Areas

| Context | CSS |
|---------|-----|
| Fixed bottom bar | `padding-bottom: env(safe-area-inset-bottom)` |
| Fixed header | `padding-top: env(safe-area-inset-top)` |
| Notch devices | Test iPhone X+ |

---

# Orientation

## Landscape (Mobile)

| Rule | Detail |
|------|--------|
| Hero | Shorter height |
| Sticky bars | May overlap — test |
| Keyboard | Ensure inputs visible |

## Portrait

Default design orientation.

---

# Foldable Devices

| State | Approach |
|-------|----------|
| Single pane | Standard mobile layout |
| Dual pane | Treat as tablet `md+` when width ≥ 768px |
| Spanning | **Future** — single column per pane |

---

# High DPI & Retina

| Asset | Rule |
|-------|------|
| Icons | SVG preferred — [13_ICON_SYSTEM.md](./13_ICON_SYSTEM.md) |
| Photos | 2× source in `srcset` |
| Logos | SVG or 2× PNG |

---

# Responsive Performance

| Technique | Mobile | Desktop |
|-----------|--------|---------|
| Lazy load | Aggressive below fold | Below fold |
| Code split | Route-level | Route-level |
| Hydration | Minimal client JS on catalog | Full interactivity |
| Images | Smaller `sizes` | Larger variants |

**Targets:** [VISION.md §34](./VISION.md#34-performance-philosophy--budget) — Lighthouse mobile 90+.

### Lazy Loading

- Product grids: lazy
- Hero: eager + `priority`
- Carousel off-screen slides: lazy

### Hydration Strategy

| Page | Strategy |
|------|----------|
| PLP | Server components; client for filters |
| PDP | Gallery client; SEO content server |
| Checkout | Client — form state |

---

# Accessibility Relationship

Responsive and accessible are the same problem at different angles.

| Topic | Cross-ref |
|-------|-----------|
| Touch targets | [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md) |
| Zoom 200% | Layout must not break |
| Reflow | No horizontal scroll at 320px |
| Reduced motion | [08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md) |

---

# Browser Support Policy

Official browser support tiers for engineering and QA. **Graceful degradation** — not pixel-identical legacy support.

## Supported (P0 — Full Experience)

| Browser | Versions | Notes |
|---------|----------|-------|
| **Chrome** | Latest 2 major | Android + desktop — primary dev target |
| **Safari** | Latest 2 major | iOS + macOS — WebKit quirks tested |
| **Edge** | Latest 2 major | Chromium — desktop corporate users |
| **Firefox** | Latest 2 major | Gecko engine coverage |
| **Samsung Internet** | Latest on Galaxy | Significant India Android share |

**Expectation:** All features, animations, checkout, and admin workflows work. WCAG 2.2 AA — [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md).

## Graceful Degradation (P1 — Functional)

| Browser | Behaviour |
|---------|-----------|
| Older supported majors (3rd back) | Core commerce works; cosmetic effects may simplify |
| Browsers without AVIF | WebP → JPEG fallback — [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md) |
| No `prefers-reduced-motion` | Site still usable; motion plays |
| No container queries (legacy) | Viewport breakpoints apply |

## Not Supported

| Browser | Policy |
|---------|--------|
| Internet Explorer | Not supported |
| Opera Mini extreme savings | Best-effort; no guarantee |
| Embedded WebViews < 2 years old | Test case-by-case |

**Engineering note:** Use progressive enhancement — semantic HTML and form POST always work without JS for critical paths where feasible.

**Designer note:** Do not design for unsupported browsers; do not block modern CSS that degrades safely.

---

# Device Matrix

Living compatibility matrix for QA. Update when market data shifts or new flagship devices launch.

> **Owner:** QA + Design System · **Review:** Quarterly · **Tooling:** BrowserStack / physical device lab

| Device | Viewport | OS | Status | Priority flows |
|--------|----------|-----|--------|----------------|
| **iPhone SE (3rd gen)** | 375×667 | iOS | **Required** | Homepage, checkout, PDP |
| **iPhone 15 Pro** | 393×852 | iOS | **Required** | Safe areas, sticky bars |
| **Pixel 7** | 412×915 | Android 13+ | **Required** | Chrome, TalkBack spot-check |
| **Galaxy A54** | 412×915 | Android 13+ | **Required** | Samsung Internet, mid-range perf |
| **iPad Mini** | 768×1024 | iPadOS | **Required** | Tablet grid, drawer → split |
| **iPad Pro 12.9"** | 1024×1366 | iPadOS | Recommended | Admin table, landscape |
| **MacBook Air 13"** | 1280×800 | macOS | **Required** | Full nav, PDP split |
| **Windows laptop** | 1366×768 | Windows | Recommended | Common corporate resolution |
| **27" / 4K monitor** | 2560×1440+ | Desktop | **Optional** | Content cap 1400px, ultra-wide margins |
| **Galaxy Fold (cover)** | 280×653 | Android | Optional | Foldable — single pane |
| **Galaxy Fold (open)** | 717×512 | Android | Optional | Foldable — dual pane as tablet |

### Status Definitions

| Status | Meaning |
|--------|---------|
| **Required** | Must pass release QA on every storefront release |
| **Recommended** | Test on major releases; fix P0/P1 if found |
| **Optional** | Best-effort; document known issues |

### Flow × Device Matrix

| Flow | Required devices |
|------|------------------|
| Browse → PDP → cart | iPhone SE + Galaxy A54 |
| Guest checkout + UPI | iPhone 15 + Pixel 7 |
| Account / Journey | iPhone SE + MacBook |
| Admin catalog edit | iPad Mini landscape + MacBook |
| Search + filters | Pixel 7 + MacBook |

---

# Testing Strategy

## Browsers

See [Browser Support Policy](#browser-support-policy) for full tiers.

| Browser | Priority |
|---------|----------|
| Chrome (Android + desktop) | P0 |
| Safari (iOS + macOS) | P0 |
| Edge (desktop) | P0 |
| Firefox | P0 |
| Samsung Internet | P0 |

## Devices

See [Device Matrix](#device-matrix) for the living compatibility list.

## Test Matrix

| Flow | Devices |
|------|---------|
| Homepage → PLP → PDP | iPhone SE + Galaxy A54 + Chrome desktop |
| Checkout | Pixel 7 + Safari iOS |
| Admin table | iPad Mini landscape + MacBook |
| Sticky header + safe area | iPhone 15 Pro |

---

# Responsive Checklist

| ☐ | Item |
|---|------|
| ☐ | Designed at 375px first |
| ☐ | No horizontal scroll 320–2560 |
| ☐ | Touch targets 44px |
| ☐ | Typography ≥ 16px body |
| ☐ | Images have `sizes` |
| ☐ | Nav works keyboard + touch |
| ☐ | Sticky elements tested iOS |
| ☐ | Safe area insets on fixed UI |
| ☐ | Tested on Required devices — [Device Matrix](#device-matrix) |
| ☐ | P0 browsers pass — [Browser Support Policy](#browser-support-policy) |
| ☐ | Lighthouse mobile 90+ |
| ☐ | axe pass — [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md) |
| ☐ | Severity P0/P1 resolved before release |

---

# Anti-Patterns

| Anti-pattern | Why |
|--------------|-----|
| `display: none` for core content | Hides from everyone |
| Desktop-only hover actions | Mobile users excluded |
| Fixed `px` widths | Breaks small screens |
| Separate mobile site | SEO + maintenance |
| 6 breakpoints per component | Unmaintainable |
| `100vh` on mobile | Address bar jump |
| Horizontal page scroll | Accidental swipe confusion |

---

# Future Devices

| Device class | Preparation |
|--------------|-------------|
| Foldables | Container queries — [14_LAYOUT_SYSTEM.md §Container Queries](./14_LAYOUT_SYSTEM.md#container-queries) |
| AR viewers | PDP modal overlay |
| TV / kiosk | Not in scope v1 |
| Watch | Not in scope |

---

# Governance

| Change | Owner |
|--------|-------|
| New breakpoint | Design system + eng — rare |
| Component responsive spec | Component owner |
| Performance regression | Eng blocks release |

---

# Versioning

| Version | Scope |
|---------|-------|
| 1.0 | Breakpoints + component matrix |
| 1.1 | Device matrix; browser support policy |
| Minor | New component row |
| Major | Breakpoint value change |

---

*Khilona Junction Responsive Design System v1.1*
