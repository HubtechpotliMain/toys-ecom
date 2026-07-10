# Khilona Junction — Icon System

**UI Icon Standards, Grid & Usage**

*Version 1.1*

---

## Document Authority

| Document | Role |
|----------|------|
| **[02_BRAND_GUIDELINES.md](./02_BRAND_GUIDELINES.md)** | Iconography summary (§15) |
| **[03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md)** | Size spacing tokens |
| **[05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md)** | Icon colours |
| **[08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md)** | Animated icons |
| **[11_COMPONENT_LIBRARY.md](./11_COMPONENT_LIBRARY.md)** | Icon in components |
| **[12_FIGMA_SYSTEM.md](./12_FIGMA_SYSTEM.md)** | Figma icon page |
| **13_ICON_SYSTEM.md** (this document) | **Complete icon system** |

**Implementation:** [Lucide React](https://lucide.dev) in `@repo/ui` — stroke icons default.

**Audience:** Designers, engineers, AI agents.

---

# Icon Philosophy

Icons are **functional shorthand** — navigation, actions, status. They appear thousands of times; consistency is non-negotiable.

| Icons are | Icons are not |
|-----------|---------------|
| Legible at 16px | Decoration on every row |
| Stroke-consistent | Mixed icon families |
| Meaningful + labelled when needed | Logo replacements |
| Lucide-first | Emoji, random SVG packs |

**Railway custom icons** only for brand concepts (journey, platform) — not cart, search, account. — [02_BRAND_GUIDELINES.md §15](./02_BRAND_GUIDELINES.md#15-iconography)

---

# Stroke vs Filled vs Duotone

| Style | Use | Default |
|-------|-----|---------|
| **Stroke (outline)** | All UI actions, nav, forms | ✅ **Yes** |
| **Filled** | Active/selected nav state only | Rare |
| **Duotone** | **Not used** | ❌ |
| **Rounded vs Sharp** | Lucide rounded caps — match brand | ✅ Rounded |

---

# Technical Spec

| Property | Value |
|----------|-------|
| Library | Lucide React |
| Default grid | **24×24** |
| Dense UI | **20×20** |
| Stroke width | **1.5–2px** (scale with size) |
| Cap / join | Round |
| Colour default | `text-surface-ink` |
| Muted | `text-surface-ink-muted` |
| Active | `text-trust-700` or `text-joy-700` |
| Danger | `text-ember-500` |

---

# Sizes

| Token | px | Use |
|-------|-----|-----|
| `icon-xs` | 16 | Inline with body-sm, dense tables |
| `icon-sm` | 20 | Compact buttons, admin |
| `icon-md` | **24** | Default — nav, actions |
| `icon-lg` | 32 | Empty states, feature callouts |
| `icon-xl` | 48 | Onboarding only |

**Touch target:** Icon button `44×44` — icon may be 20–24px centred.

---

# Grid & Spacing

| Rule | Value |
|------|-------|
| Optical centre | Lucide built-in |
| Gap icon + label | `space/2` (8px) |
| Icon in button | `gap-2` |
| Standalone padding | `p-2` minimum for 24px icon |

Figma: [12_FIGMA_SYSTEM.md](./12_FIGMA_SYSTEM.md) — Icons page organised by category below.

---

# Icon Categories

Organise Figma and future icon search (400+ icons) by **category**, not alphabet alone.

| Category | Purpose | Example Lucide icons |
|----------|---------|----------------------|
| **Navigation** | Wayfinding, menus | `Menu`, `ChevronDown`, `Home`, `ArrowLeft` |
| **Commerce** | Cart, checkout, products | `ShoppingCart`, `ShoppingBag`, `CreditCard`, `Package` |
| **Status** | Feedback, states | `CheckCircle2`, `AlertCircle`, `Info`, `XCircle` |
| **Communication** | Notifications, support | `Bell`, `Mail`, `MessageCircle`, `Phone` |
| **Media** | Images, video, gallery | `Image`, `Camera`, `Play`, `ZoomIn` |
| **Arrows** | Direction, expand/collapse | `ChevronRight`, `ArrowRight`, `ExternalLink` |
| **Actions** | CRUD, edit, delete | `Plus`, `Pencil`, `Trash2`, `Download`, `Upload` |
| **Account** | User, settings, security | `User`, `Settings`, `LogOut`, `Lock` |
| **Railway** | Brand-specific journey | `kj-icon-platform`, `kj-icon-journey`, `kj-icon-signal` |
| **Social** | Share, external platforms | `Share2`, `Instagram` (marketing only) |
| **Brand** | Logo mark — not Lucide | `BrandLogo` component — [06_LOGO_GUIDELINES.md](./06_LOGO_GUIDELINES.md) |
| **Development** | Code, API, docs | `Code`, `Terminal`, `FileJson` |
| **Admin** | Dashboard, ops | `LayoutDashboard`, `Users`, `ClipboardList` |
| **Analytics** | Charts, metrics | `BarChart3`, `TrendingUp`, `PieChart` |
| **Marketing** | Campaigns, promo | `Megaphone`, `Tag`, `Gift` |
| **Security** | Trust, privacy | `Shield`, `ShieldCheck`, `Eye`, `EyeOff` |

## Figma Folder Structure

```text
Icons
├── Navigation
├── Commerce
├── Status
├── Communication
├── Media
├── Arrows
├── Actions
├── Account
├── Railway          # Custom only
├── Social
├── Brand            # Logo instances — not stroke icons
├── Development
├── Admin
├── Analytics
├── Marketing
├── Security
├── States           # Filled active variants
└── Archive
```

**Naming:** `Icons / {Category} / {LucideName}` — e.g. `Icons / Commerce / ShoppingCart`.

---

# Naming

## Lucide (code)

```tsx
import { ShoppingCart, Search, Heart } from 'lucide-react';
```

Use official Lucide names — PascalCase in React.

## Custom railway icons (future)

```text
kj-icon-{concept}
kj-icon-platform
kj-icon-journey
kj-icon-signal
kj-icon-track
```

SVG in `packages/ui/src/icons/` or `assets/icons/railway/`.

---

# Semantic Icon Map

| Concept | Lucide icon | Never |
|---------|-------------|-------|
| Cart | `ShoppingCart` | Train |
| Search | `Search` | Train |
| Account | `User` | Train |
| Wishlist | `Heart` | Train |
| Menu | `Menu` | Train |
| Close | `X` | — |
| Success | `CheckCircle2` | — |
| Error | `AlertCircle` | — |
| Truck / shipping | `Truck` | — |
| Shield / trust | `Shield` | — |
| Journey tracking | `MapPin` or custom `kj-icon-journey` | Cartoon train in nav |

---

# Icon Decision Tree

Use this before picking or requesting a new icon. **Default answer is Lucide** — custom only when tree routes to Railway or Brand.

```text
What do you need?
│
├─ Brand / company identity?
│     └─ → Logo component (BrandLogo) — NOT an icon
│
├─ Railway / journey / platform metaphor?
│     ├─ Collection / platform heading? → kj-icon-platform (or LayoutGrid if generic UI)
│     ├─ Order tracking / journey?      → kj-icon-journey (or MapPin)
│     ├─ Stock / dispatch signal?       → kj-icon-signal (or Circle + label)
│     └─ Section divider?               → Track line (1px) — often NO icon
│
├─ Shopping / cart?
│     └─ → ShoppingCart
│
├─ Checkout / payment?
│     └─ → CreditCard (or Wallet for UPI context + label)
│
├─ Product / SKU / package?
│     └─ → Package or Box
│
├─ Collection / category grid?
│     └─ → LayoutGrid or Grid3x3
│
├─ Search?
│     └─ → Search
│
├─ Account / profile?
│     └─ → User or CircleUser
│
├─ Wishlist / save?
│     └─ → Heart
│
├─ Success / error / warning?
│     └─ → CheckCircle2 / AlertCircle / AlertTriangle (+ text label)
│
├─ Shipping / delivery?
│     └─ → Truck
│
├─ Trust / safety / returns?
│     └─ → Shield or ShieldCheck
│
├─ Delete / remove?
│     └─ → Trash2
│
├─ Edit?
│     └─ → Pencil
│
├─ Close / dismiss?
│     └─ → X
│
├─ Menu / navigation drawer?
│     └─ → Menu
│
├─ Expand / go forward?
│     └─ → ChevronRight or ArrowRight
│
├─ Admin / dashboard?
│     └─ → LayoutDashboard
│
└─ None of the above?
      └─ Search Lucide by category (above) → still no match? → Request custom (rare)
```

## Decision Rules

| Rule | Detail |
|------|--------|
| **Train is not a shortcut** | Never use train emoji/SVG for cart, search, account |
| **Icon + label** | Status and commerce always pair with text |
| **One icon per concept** | Don't swap `ShoppingBag` and `ShoppingCart` in same flow |
| **New custom icon** | Requires design system approval + `kj-icon-*` naming |

---

# Animation

| Icon | Motion | Duration |
|------|--------|----------|
| Wishlist heart | Scale 1.25 tap | 150ms — `wishlistHeart` |
| Cart | Bump 1→1.2→1 | 250ms — `cartBump` |
| Loading | `Spinner` component only | — |
| Nav icons | **No** spin or bounce | — |

*Full motion: [08_MOTION_SYSTEM.md §24](./08_MOTION_SYSTEM.md#24-micro-interactions)*

**Reduced motion:** No scale animation — opacity flash or none.

---

# Accessibility

| Rule | Implementation |
|------|----------------|
| Decorative | `aria-hidden="true"` when label exists |
| Icon-only button | Required `aria-label` |
| Status | Icon + text — never colour/icon alone |
| Focus | On button wrapper — not SVG |

---

# When to Use Icons

| ✅ Use | ❌ Don't |
|--------|---------|
| Nav, cart, search, close | Logo replacement |
| Trust row (shield, truck) | Emoji as icons |
| Form helpers (calendar, eye) | Custom inconsistent sets |
| Platform hints (subtle) | Train on every product row |

---

# Railway Icons

Custom stroke icons for **brand-specific** UI only:

| Icon | UI usage |
|------|----------|
| Platform | Collection headers |
| Journey | Order tracking |
| Signal | Status badge |
| Track | Section divider (1px line often sufficient) |

Spec: 24×24, 1.5px stroke, `trust-700` or `neutral-500`.

---

# Figma Organization

Organise by [Icon Categories](#icon-categories) — not flat A–Z list.

```text
Icons
├── {Category} /     # Navigation, Commerce, …
│     └── {Name}
├── Railway / Custom
├── States
└── Archive
```

Publish as components; swap in buttons via instance properties.

---

# Export

| Context | Format |
|---------|--------|
| Web (Lucide) | React package — no manual export |
| Custom railway | SVG optimized |
| Marketing | SVG or PNG @2x |

---

# Governance

| Change | Process |
|--------|---------|
| New Lucide usage | No approval — use existing |
| New custom icon | Brand + design system review |
| Replace library | **Forbidden** without migration |

---

# Do's & Don'ts

| Do | Don't |
|----|-------|
| Use Lucide consistently | Mix Feather, Heroicons randomly |
| Pair with labels for clarity | Icon-only checkout steps |
| 24px default | 12px primary nav |
| `currentColor` inheritance | Hardcoded hex per icon |
| Animate wishlist/cart only | Spinning cart icon |

---

*Khilona Junction Icon System v1.1 — includes icon categories and decision tree. Extends [02_BRAND_GUIDELINES.md §15](./02_BRAND_GUIDELINES.md#15-iconography)*
