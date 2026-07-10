# Khilona Junction — Figma System

**Design Tool Architecture, Libraries & Handoff Standards**

*Version 1.1*

---

## Document Authority

| Document | Role |
|----------|------|
| **[VISION.md](./VISION.md)** | Product principles, design north star |
| **[02_BRAND_GUIDELINES.md](./02_BRAND_GUIDELINES.md)** | Brand identity summary |
| **[03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md)** | Token values — sync to Figma Variables |
| **[04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md)** | Type styles |
| **[05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md)** | Colour variables |
| **[06_LOGO_GUIDELINES.md](./06_LOGO_GUIDELINES.md)** | Logo components |
| **[07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md)** | Mascot components |
| **[08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md)** | Prototype motion timing |
| **[09_ILLUSTRATION_SYSTEM.md](./09_ILLUSTRATION_SYSTEM.md)** | Illustration pages + asset library |
| **[11_COMPONENT_LIBRARY.md](./11_COMPONENT_LIBRARY.md)** | Component parity with code |
| **[13_ICON_SYSTEM.md](./13_ICON_SYSTEM.md)** | Icon library |
| **12_FIGMA_SYSTEM.md** (this document) | **Figma workspace rules** |

**Audience:** Product designers, brand designers, design engineers, Cursor AI agents.

**Principle:** Figma and code share **one token source of truth**. Figma Variables mirror `@repo/config` — designers don't invent hex in frames.

---

# Figma Philosophy

| Belief | Practice |
|--------|----------|
| **Single file of truth** | One published Design System library |
| **Variables first** | Colour, spacing, radius via Variables — not local styles |
| **Components = code** | Figma component names match React export names |
| **Dev Mode ready** | Every component links to doc + Storybook |
| **Railway is grammar** | Naming uses platform, journey — not decoration |

Cursor generates code from specs — **designers need rules** so generated UI matches `@repo/ui`.

---

# File Structure

## Workspace

```text
Khilona Junction (Figma Team)
├── 📘 Design System (published library)
├── 📗 Storefront — Product Design
├── 📙 Admin — Product Design
├── 📕 Marketing — Campaigns
└── 📓 Archive
```

## Design System File — Pages

```text
Cover & Changelog
├── Foundations
│     ├── Colours (variables)
│     ├── Typography
│     ├── Spacing & Grid
│     ├── Effects (shadow, blur)
│     └── Motion (annotation)
├── Icons
├── Illustrations
├── Components
│     ├── Inputs
│     ├── Navigation
│     ├── Feedback
│     ├── Ecommerce
│     └── Layout
├── Patterns
│     ├── Homepage
│     ├── PDP
│     ├── Checkout
│     └── Account
├── Prototypes
└── Archive
```

---

# Libraries

| Library | Contents | Published to |
|---------|----------|--------------|
| **KJ Design System** | Tokens, components, icons | Storefront, Admin, Marketing files |
| **KJ Illustrations** | Optional split if file size grows | Marketing, empty states |
| **KJ Mascot** | Train poses — [07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md) | Illustration scenes only |

**Rule:** Never detach published components in product files — use overrides only.

---

# Variables (Tokens)

Sync with [03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md) and [05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md).

## Variable Collections

| Collection | Modes | Examples |
|------------|-------|----------|
| **Colour / Brand** | Light, Dark (future) | `joy/500`, `trust/700`, `surface/cloud` |
| **Colour / Semantic** | Light, Dark | `text/primary`, `border/default` |
| **Spacing** | Default | `space/1` → `space/24`, `comfort`, `breathe`, `hero` |
| **Radius** | Default | `radius/button`, `radius/card` |
| **Typography** | Default | `font/display`, `size/body-md` |

## Naming

```text
category/token/step
joy/500
surface/cloud
space/comfort
radius/card
```

Match CSS: `--color-joy-500` ↔ Figma `joy/500`.

---

# Typography

Figma text styles map to [04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md):

| Style name | Font | Size/weight |
|------------|------|-------------|
| `Display/XL` | Manrope | 48/700 |
| `Section/Title` | Manrope | 36/700 |
| `Body/MD` | Inter | 16/400 |
| `Product/Name` | Inter | 14/600 |
| `Price` | Inter | 16/700 |

**Logo wordmark** is not a text style — use logo component from [06_LOGO_GUIDELINES.md](./06_LOGO_GUIDELINES.md).

---

# Auto Layout

| Rule | Value |
|------|-------|
| Spacing between items | Token variables only — `space/4`, `space/6` |
| Padding | `comfort` (24) for cards |
| Resizing | Hug contents unless fill required |
| Alignment | Match flex patterns in Tailwind |

---

# Variants & Components

## Variant Properties

| Property | Example values |
|----------|----------------|
| `variant` | default, outline, ghost, destructive |
| `size` | sm, default, lg, icon |
| `state` | default, hover, focus, disabled, loading |
| `breakpoint` | mobile, desktop (annotation only) |

Align with CVA in code — [11_COMPONENT_LIBRARY.md](./11_COMPONENT_LIBRARY.md).

## Component Naming

```text
Components / {Category} / {Name}
Components / Inputs / Button
Components / Ecommerce / ProductCard
```

Must match React: `Button`, `ProductCard`.

---

# Component Lifecycle (Figma)

Mirrors code lifecycle — [11_COMPONENT_LIBRARY.md § Component Lifecycle](./11_COMPONENT_LIBRARY.md#component-lifecycle).

```text
Draft → Experimental → Beta → Stable → Deprecated → Removed
```

Every component in the Design System library displays a **lifecycle badge** on the component description frame (top-right) and in the component name suffix when not Stable.

## Badge System

| Badge | Stage | Use in product files? |
|-------|-------|------------------------|
| ⚪ **Draft** | Design exploration only | ❌ |
| 🟣 **Experimental** | Not published / WIP page | ❌ |
| 🟡 **Beta** | Published; API may change | 🟡 With approval |
| 🟢 **Stable** | Production-ready | ✅ |
| 🔴 **Deprecated** | Superseded — link replacement | 🟡 Migrate only |
| ⬛ **Removed** | Moved to Archive | ❌ |

## Figma Implementation

| Practice | Detail |
|----------|--------|
| **Badge component** | `Meta / LifecycleBadge` — variant property `stage` |
| **Component description** | First line: `🟢 Stable` or `🟡 Beta` |
| **Publish rule** | Only 🟢 and 🟡 appear in published library |
| **Product files** | Filter library — hide Draft, Experimental, Deprecated |
| **Sync** | Badge must match `11_COMPONENT_LIBRARY.md` lifecycle table |

**Designers:** If you see 🟡 Beta on a component, check Appendix D for API stability before wide use.

---

# Icons

Dedicated page — [13_ICON_SYSTEM.md](./13_ICON_SYSTEM.md) — **categories** and **decision tree**.

| Rule | Detail |
|------|--------|
| Library | Lucide base + custom railway set |
| Grid | 24×24 |
| Organisation | By category (Navigation, Commerce, …) — not flat list |
| Component | `Icons / {Category} / {name}` |

---

# Illustrations

Structure mirrors [09_ILLUSTRATION_SYSTEM.md § Illustration Asset Library](./09_ILLUSTRATION_SYSTEM.md#illustration-asset-library):

```text
Illustrations
  → Families
  → Scenes
  → Exports
  → Variants
  → Archive
```

Export names = file paths in `assets/illustrations/`.

---

# Prototypes

| Setting | Value |
|---------|-------|
| Device | iPhone 14 + Desktop 1440 |
| Motion | [08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md) — annotate duration on transition |
| Flows | Homepage → PLP → PDP → Cart → Checkout |
| Smart animate | Transform + opacity only |

**Don't** prototype bounce easing as default.

---

# Dev Mode

| Practice | Detail |
|----------|--------|
| **Component description** | Link to `11_COMPONENT_LIBRARY.md` anchor |
| **Props table** | Mirror key API variants |
| **Code connect** | Map to `@repo/ui/{export}` when available |
| **Assets** | Export 1x, 2x; SVG for icons |
| **Ready for dev** | Checkbox when Stable lifecycle |

## Handoff Checklist (Dev Mode)

| ☐ | Item |
|---|------|
| ☐ | Uses published library components |
| ☐ | Variables only — no rogue hex |
| ☐ | All text styles applied |
| ☐ | Auto layout on responsive frames |
| ☐ | Dev Mode links to doc |
| ☐ | Matches Stable component in code |

---

# Design Review Checklist

**Before publish** — library update, marketing handoff, or "Ready for dev" sign-off. Design system lead approves.

## Before Publish

| # | Check | Blocker if fail |
|---|-------|-----------------|
| ☐ | **Uses Variables** — colour, spacing, radius from collections | Yes |
| ☐ | **Uses Components** — no detached instances in final frames | Yes |
| ☐ | **Uses Auto Layout** — responsive frames, token gaps | Yes |
| ☐ | **Responsive** — mobile (375) + desktop (1440) variants or constraints | Yes for storefront |
| ☐ | **Accessibility checked** — contrast, touch 44px, focus states annotated | Yes |
| ☐ | **Dev Mode ready** — description, props, doc link, code path | Yes for Stable |
| ☐ | **Tokens only** — no local hex, no magic numbers | Yes |
| ☐ | **Naming correct** — frames, components match [Naming Conventions](#naming-conventions) | Yes |
| ☐ | **Lifecycle badge** — correct 🟢/🟡/🔴 on components | Yes for library publish |
| ☐ | **Prototype updated** — if flow changed, prototype page synced | No — but required for UX review |
| ☐ | **Approved** — design system or brand sign-off recorded on Cover changelog | Yes |

## Quick Reference

```text
Variables → Components → Auto Layout → Responsive → A11y → Dev Mode → Tokens → Naming → Lifecycle → Prototype → Approved
```

Failed **blocker** items return the frame to WIP — do not publish library or mark "Ready for dev."

---

# Naming Conventions

| Object | Convention |
|--------|------------|
| Page | `PascalCase` or emoji prefix |
| Frame | `{Flow}/{Screen}/{State}` |
| Component | Match React PascalCase |
| Variant | `property=value` |
| Variable | `category/token` |
| Export | `kj-{type}-{name}@2x` |

---

# Governance

| Action | Owner |
|--------|-------|
| Publish library | Design system lead |
| New component in Figma | Pair with `@repo/ui` PR |
| Variable change | Sync `03_DESIGN_TOKENS` + engineering |
| Archive page | Quarterly cleanup |

---

# Versioning

| Figma library version | Trigger |
|----------------------|---------|
| Major | Breaking component restructure |
| Minor | New components / variables |
| Patch | Bugfix, description |

Changelog on **Cover** page of Design System file.

---

# Relationship to Cursor / AI

When AI generates UI:

1. Read `11_COMPONENT_LIBRARY.md` for component names
2. Read `03_DESIGN_TOKENS.md` for token classes
3. Figma is visual reference — **code package is authoritative** for behaviour

Designers update Figma **after** Stable components ship — or in parallel on shared branch.

---

*Khilona Junction Figma System v1.1 — includes component lifecycle badges and design review checklist.*
