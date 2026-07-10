# Khilona Junction — Illustration System

**Official Illustration Language, Assets & Production Standards**

*Version 1.0*

---

## Document Authority

| Document | Role |
|----------|------|
| **[VISION.md](./VISION.md)** | Premium positioning, railway metaphor, media philosophy |
| **[02_BRAND_GUIDELINES.md](./02_BRAND_GUIDELINES.md)** | Illustration summary (§16, §19–20), railway language (§21) |
| **[03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md)** | Spacing, radius, opacity, blur tokens |
| **[04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md)** | Copy paired with illustrations |
| **[05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md)** | Illustration palette — joy, trust, neutrals |
| **[06_LOGO_GUIDELINES.md](./06_LOGO_GUIDELINES.md)** | Logo vs illustration boundaries |
| **[07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md)** | Train character — expressions, poses, frequency |
| **[08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md)** | Animation-ready exports, reduced motion |
| **09_ILLUSTRATION_SYSTEM.md** (this document) | **Complete illustration system** |

**Rules:**

1. **Mascot character rules** → [07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md). This document covers **illustration system** including mascot *integration*, not character redesign.
2. **Color hex** → [05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md). Use brand tokens only.
3. **Railway grammar** → [02_BRAND_GUIDELINES.md §21](./02_BRAND_GUIDELINES.md#21-railway-design-language). Illustration supports language — not theme-park decoration.
4. **Photography outranks illustration** on product surfaces — [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md).

**Audience:** Illustrators, brand designers, product designers, engineers, marketers, AI agents.

---

# Illustration Philosophy

Illustration at Khilona Junction fills **gaps photography cannot**: empty states, onboarding, editorial storytelling, and bounded brand warmth. It never competes with product images on commerce paths.

| Illustration is for | Illustration is not for |
|---------------------|-------------------------|
| Emotional clarity at zero-data moments | Product card backgrounds |
| Editorial and educational content | Checkout distraction |
| Mascot journey narrative | Navigation chrome overload |
| Campaign hero support (secondary to photo) | Stock clipart replacement |

**Hierarchy:** Photography → Product UI → Illustration → Mascot moment.

---

# Illustration Principles

| # | Principle | Rationale |
|---|-----------|-------------|
| 1 | **Original** | Khilona-owned assets — licensable, consistent |
| 2 | **Premium** | Refined vector — not clip art |
| 3 | **Minimal** | Few elements, generous negative space |
| 4 | **Warm** | Joy orange + trust navy — [05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md) |
| 5 | **Purposeful** | Every scene answers a user question |
| 6 | **Bounded mascot** | Max 2 mascot moments per session — [07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md) |
| 7 | **Animation-ready** | Layers separated for motion — [08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md) |
| 8 | **Accessible** | Meaningful alt text or decorative marking |
| 9 | **Performant** | SVG/WebP/AVIF — optimized delivery |
| 10 | **Railway as grammar** | Tracks/platforms when narrative fits — not wallpaper |

*Parent summary: [02_BRAND_GUIDELINES.md §16](./02_BRAND_GUIDELINES.md#16-illustration-style)*

---

# Brand Style

| Attribute | Direction |
|-----------|-----------|
| **Mood** | Calm confidence, gentle joy |
| **Line** | Clean vector; optional 1px navy stroke at small sizes |
| **Fill** | Flat colour + soft gradient on hero objects only |
| **Character** | Premium smiling train when mascot present |
| **Environment** | Abstract stations — not literal Indian railway photos |
| **People** | Simplified, diverse, non-caricature — editorial only |

---

# Visual Language

```
Warm neutrals (ground)
    + Joy orange (focal accent)
    + Trust navy (structure, tracks, signage)
    + Optional spark/wonder single highlight
    + Generous cloud/mist negative space
```

**80/15/5 rule applies** to illustration frames — same as UI — [05_COLOR_SYSTEM.md §1](./05_COLOR_SYSTEM.md#1-color-philosophy).

---

# 2D vs 3D

| Mode | Use | Frequency |
|------|-----|-----------|
| **2D flat vector** | Default — UI, empty states, icons | 90%+ |
| **2D with soft depth** | Gradients, layered planes | Common |
| **3D render** | Campaign hero, packaging key visual | Rare, approved |
| **Photograph composite** | Never mix 3D train with product photo without retouch approval |

**Default:** Flat vector with subtle depth — [02_BRAND_GUIDELINES.md §16](./02_BRAND_GUIDELINES.md#16-illustration-style).

---

# Depth

| Layer | Content | Treatment |
|-------|---------|-----------|
| **Foreground** | Mascot, key object | Full saturation |
| **Midground** | Platform, props | 90% saturation |
| **Background** | Clouds, city silhouette | 40–60% saturation, mist tones |

Max **3 depth planes** per scene — [02_BRAND_GUIDELINES.md §16](./02_BRAND_GUIDELINES.md#16-illustration-style).

---

# Perspective

| Context | Perspective |
|---------|-------------|
| Mascot scenes | 3/4 front — consistent with [07_MASCOT_GUIDELINES.md §5](./07_MASCOT_GUIDELINES.md#5-pose-library) |
| Railway tracks | Subtle one-point toward horizon — optional |
| Icons | Flat — no perspective |
| Editorial hero | Isometric **discouraged** — feels gaming, not premium |

---

# Lighting

| Property | Standard |
|----------|----------|
| Key light | Soft top-left |
| Shadows | Warm-neutral `rgba(26,26,26,0.08)` — not harsh drop |
| Specular | None on UI illustrations |
| Rim light | Optional on campaign 3D only |

Matches product photography lighting philosophy — [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md).

---

# Texture

| Allowed | Forbidden |
|---------|-----------|
| Subtle paper grain at 3% on editorial backgrounds | Heavy noise, grunge |
| Clean vector fills | Photographic textures on icons |
| Soft gradient meshes on sky | Realistic rust/metal photo textures |

---

# Shapes & Geometry

| Shape | Use |
|-------|-----|
| **Rounded rects** | Platform signs, cards — aligns with `rounded-card` |
| **Circles** | Signals, wheels — full round |
| **Parallel lines** | Tracks — 2px at 1x |
| **Organic curves** | Smoke, clouds — Bézier smooth |

*Shapes in UI: [02_BRAND_GUIDELINES.md §19](./02_BRAND_GUIDELINES.md#19-shapes--patterns)*

---

# Curves

- Corner radius on illustrated UI elements matches **12px card** token — [03_DESIGN_TOKENS.md §5](./03_DESIGN_TOKENS.md#5-radius-tokens)
- Smoke and clouds use **continuous curves** — no pointy zigzags
- Track rails never sharp 90° bends in hero scenes

---

# Negative Space

Premium = air. Illustration compositions reserve **40–60%** empty cloud/mist area.

| Rule | Application |
|------|-------------|
| Don't fill every corner | Centre focal mass |
| Text-adjacent illustrations | Leave clear zone for copy — [04_TYPOGRAPHY.md §8](./04_TYPOGRAPHY.md#8-reading-width) |
| Mobile crops | Focal point centred — see Responsive Illustration |

---

# Composition

| Rule | Detail |
|------|--------|
| **Single focal point** | One train OR one object cluster |
| **Rule of thirds** | Horizon on lower third for landscape scenes |
| **Max elements** | 3 illustration components + mascot — [02_BRAND_GUIDELINES.md §20](./02_BRAND_GUIDELINES.md#20-illustration-components) |
| **Balance** | Visual weight toward reading direction (LTR) |

---

# Scale

| Context | Illustration scale |
|---------|-------------------|
| Empty state | 200–320px width |
| Section supporting | 120–200px |
| Hero supporting | 40% width max — photo/CTA dominate |
| Icon illustration | 48–64px |

Mascot scale relative to scene — [07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md).

---

# Scene Building

## Scene Recipe

1. **Ground** — cloud/mist base or subtle platform
2. **Structure** — tracks, signage (if railway narrative)
3. **Subject** — mascot or category object
4. **Accent** — one joy orange focal
5. **Air** — negative space buffer

## Scene Types by Funnel

| Funnel stage | Scene tone |
|--------------|------------|
| Discovery | Arrival, platforms, curiosity |
| Consideration | — (use photography) |
| Cart empty | Clear platform |
| Success | Arrival celebration — once |

---

# Hero Illustrations

| Property | Standard |
|----------|----------|
| Role | Support headline — not dominate |
| Max objects | Aligns with homepage hero 4-object rule — [02_BRAND_GUIDELINES.md §29](./02_BRAND_GUIDELINES.md#29-homepage-philosophy) |
| Photography priority | Lifestyle photo primary; illustration secondary |
| Motion | One entrance — [08_MOTION_SYSTEM.md §8](./08_MOTION_SYSTEM.md#8-hero-animation) |

---

# Section Illustrations

Supporting visuals for homepage sections (Shop by Passion, Learning Lab, Gift Guide).

| Rule | Detail |
|------|--------|
| Size | ≤200px |
| Position | Beside or below `section-title` |
| Frequency | Max 1 illustrated section per scroll depth |
| Style | Category object — not mascot every time |

---

# Category Illustration Families

Passion lanes use **consistent object vocabulary** — not literal photos.

| Family | Visual vocabulary | Mood |
|--------|-------------------|------|
| **Educational** | Blocks, book, compass | Calm, curious |
| **Gift** | Wrapped box, ribbon, platform | Warm, thoughtful |
| **Collector** | Display case, certificate, premium box | Refined, precise |
| **Car collection** | Stylised coupe silhouette, track | Dynamic, clean |
| **Gaming** | Controller abstract, hex tiles | Modern, not neon arcade |
| **Sports** | Ball, bat silhouette — minimal | Energetic, restrained |

Each family uses **one accent colour** from brand palette — not rainbow category colours.

---

# Educational Illustrations

| Use | Content |
|-----|---------|
| Learning Lab | STEM motifs — gears, molecules simplified |
| Age guides | Developmental icons — neutral, inclusive |
| Safety content | Shield + check — trust navy |

Never illustrate unsafe play. Parents are primary audience.

---

# Gift Illustrations

| Use | Content |
|-----|---------|
| Gift Guide | Box, bow, platform sign "Gifts" |
| Occasion campaigns | Festival accent only on ribbon — [05_COLOR_SYSTEM.md §8](./05_COLOR_SYSTEM.md#8-future-themes) |
| Corporate gifts | Minimal — wordmark zone clear |

---

# Collector Illustrations

| Use | Content |
|-----|---------|
| Collector's Corner | Display plinth, edition badge |
| Premium drops | Wonder violet accent — single element |
| Certificate | Flat document + seal — matches packaging |

---

# Car Collection Illustrations

Abstract **side-profile** vehicles — no licensed marques unless approved.

| Rule | Detail |
|------|--------|
| Style | Geometric, premium die-cast feel |
| Colour | Body neutral; joy accent on highlight stripe |
| Scale | Wheel proportion realistic — not cartoon bubble car |

---

# Gaming Illustrations

| Rule | Detail |
|------|--------|
| Avoid | RGB neon, arcade cabinets as default |
| Prefer | Abstract controller, tile grid, headset silhouette |
| Audience | Teens and collectors — not infantile |

---

# Sports Illustrations

Minimal equipment silhouettes. **One sport icon per illustration** — not full stadium scenes.

---

# Railway Illustrations

> **Grammar not decoration:** [02_BRAND_GUIDELINES.md §21](./02_BRAND_GUIDELINES.md#21-railway-design-language)

| Element | Illustration spec |
|---------|-------------------|
| **Tracks** | Two parallel lines, `neutral-200` or `trust-200`, 2px |
| **Platform** | Rounded rect sign — label area for copy overlay |
| **Signals** | Circle + arm abstract — forest/ember for state |
| **Smoke** | 2–3 wisps, 60% opacity mist |
| **Station clock** | Simple circle — ETA contexts |

---

# Background Elements

| Element | Treatment |
|---------|-----------|
| **Clouds** | Soft blobs, mist/snow tones, max 3 |
| **Trees** | Simplified rounded — background only, desaturated |
| **Mountains** | Layered silhouettes, trust-100/200 |
| **City** | Abstract skyline — no identifiable landmarks unless campaign |

Background elements **never** compete with foreground mascot.

---

# Icon Illustrations

Distinct from Lucide UI icons — [02_BRAND_GUIDELINES.md §15](./02_BRAND_GUIDELINES.md#15-iconography).

| Property | Standard |
|----------|----------|
| Size | 48, 64, 96px export grid |
| Style | Filled vector or duotone joy+navy |
| Use | Passion lane tiles, empty states, app onboarding |
| Stroke | If outlined — 1.5px navy |

---

# Mascot Integration

| Rule | Source |
|------|--------|
| Same smile geometry as logo | [06_LOGO_GUIDELINES.md §11](./06_LOGO_GUIDELINES.md#11-railway-smile-symbol) |
| Pose/expression library | [07_MASCOT_GUIDELINES.md §4–5](./07_MASCOT_GUIDELINES.md) |
| Frequency cap | 2/session |
| No mascot on product cards | [07_MASCOT_GUIDELINES.md §7](./07_MASCOT_GUIDELINES.md#7-usage) |

Illustration **composes** mascot into scenes — does not redesign character per campaign without approval.

---

# Animation Readiness

| Export practice | Motion consumer |
|-----------------|-----------------|
| Separate layers: train, track, smoke, background | Lottie / CSS — [08_MOTION_SYSTEM.md §22](./08_MOTION_SYSTEM.md#22-mascot-animation) |
| Translate-friendly anchors | Horizontal track motion |
| No baked shadows on animated layers | CSS shadow optional |
| Static fallback PNG | `prefers-reduced-motion` |

---

# Accessibility

| Case | Requirement |
|------|-------------|
| Meaningful (empty state) | Descriptive `alt` — "Train at empty platform, your cart is clear" |
| Decorative (section fluff) | `alt=""` + `aria-hidden` if adjacent text suffices |
| Motion | Respect reduced motion — static frame |
| Colour | Don't convey state by colour alone in illustrated infographics |
| Text in illustration | Also in HTML text — not image-only |

---

# Responsive Illustration

| Breakpoint | Adaptation |
|------------|------------|
| Mobile | Crop to centre focal; reduce background detail |
| Tablet | Full scene at 80% artboard |
| Desktop | Max width constraint — don't scale infinitely |

Use `<picture>` or `srcset` for raster; SVG scales with `max-width` + `height: auto`.

---

# Illustration Tokens

> **Spacing/colour tokens:** [03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md) · **Not separate hex**

| Token role | Maps to |
|------------|---------|
| Illustration padding | `comfort` (24px) around asset in container |
| Section gap | `breathe` (32px) |
| Track colour | `neutral-200` / `trust-200` |
| Sky fill | `surface-cloud` / `joy-50` wash |
| Accent | `joy-500` single focal |

Future: `illustration-sm`, `illustration-md`, `illustration-lg` size tokens in `@repo/config`.

---

# Illustration Grid

| Artboard | Use |
|----------|-----|
| 512×512 | Icon illustrations, empty states |
| 1024×768 | Section scenes |
| 1440×900 | Editorial hero supporting |
| 24×24 grid (internal) | Icon alignment |

Snap key anchors to **8px grid** — aligns with 4px spacing system.

---

# Illustration Spacing

| Context | Spacing |
|---------|---------|
| Illustration to headline | `6` (24px) |
| Illustration to body | `4` (16px) |
| In empty state card | `p-comfort` padding |

---

# Export Formats

| Format | Use | Priority |
|--------|-----|----------|
| **SVG** | Icons, UI scenes, scalable empty states | Preferred UI |
| **AVIF** | Hero raster, complex gradients | Primary web |
| **WebP** | Fallback raster | Secondary |
| **PNG** | Email, legacy, transparency | Tertiary |
| **PDF** | Print, vendor handoff | Print only |
| **Lottie JSON** | Animated mascot — future | Motion |

---

# Optimization

| Technique | Target |
|-----------|--------|
| SVG svgo | Remove metadata, precision 2 |
| Raster long edge | 2x display max — not 4x waste |
| AVIF quality | 75–85 — visual QA |
| Strip EXIF | Privacy + size |

*Performance: [VISION.md §34](./VISION.md#34-performance-philosophy--budget)*

---

# Compression

| Format | Guideline |
|--------|-----------|
| AVIF/WebP | CDN variant generation — [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md) |
| SVG | <15KB for UI scenes |
| PNG | <100KB for email illustrations |

---

# Lazy Loading

| Context | Loading |
|---------|---------|
| Above fold hero | `eager` or priority |
| Empty state | `lazy` acceptable — small asset |
| Below fold editorial | `loading="lazy"` |
| SVG inline critical | Inline only if <2KB |

---

# AI Illustration Guidelines

Aligned with [02_BRAND_GUIDELINES.md §30](./02_BRAND_GUIDELINES.md#30-ai-branding) — **AI assists. Humans decide.**

| AI may | AI must not |
|--------|-------------|
| Draft composition sketches | Auto-publish without brand review |
| Generate background variants | Create off-brand cartoon trains |
| Suggest colour mappings from tokens | Invent new palette |
| Produce alt text drafts | Replace human illustrator for mascot |

**All AI illustration output** requires human approval before production. Mascot likeness must match [07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md).

---

# Do's

| # | Do |
|---|-----|
| 1 | Use brand colour tokens only |
| 2 | Keep scenes minimal |
| 3 | Export SVG for UI |
| 4 | Provide static reduced-motion fallback |
| 5 | Match mascot to logo smile geometry |
| 6 | Use railway elements narratively |
| 7 | Optimize for mobile width |
| 8 | Write meaningful alt text |
| 9 | Version assets in asset library |
| 10 | Prefer photography on commerce surfaces |

---

# Don'ts

| # | Don't |
|---|--------|
| 1 | Stock clipart |
| 2 | Rainbow gradients |
| 3 | Thomas / IP trains |
| 4 | Mascot on every card |
| 5 | Illustration in checkout |
| 6 | Busy repeating train patterns |
| 7 | 3D on every empty state |
| 8 | Text baked into images without HTML duplicate |
| 9 | Unoptimized 2MB PNG |
| 10 | Theme-park diorama backgrounds |

---

# Illustration Asset Library

Canonical folder structure for all illustration source files and exports. **Designers and engineers use the same paths** — no ad-hoc `hero-v3-final.png` on desktops.

## Repository Layout

```text
assets/
  illustrations/
    empty/              # Empty states (cart, wishlist, search, 404)
    hero/               # Homepage & campaign supporting art
    categories/         # Passion lane defaults (fallback when no photo)
    editorial/          # Blog, buying guides, Learning Lab
    seasonal/           # Diwali, Christmas — time-boxed; see Archive
    collector/          # Collector's Corner, certificates
    cars/               # Car collection lane
    gaming/             # Gaming lane
    sports/             # Sports lane
    gift/               # Gift guide, occasions
    education/          # STEM, Learning Lab, age guides
    backgrounds/        # Shared scene layers
      clouds/
      tracks/
      signals/
      station/
    mascot/             # Train poses — source for [07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md)
    lottie/             # Animated exports (future)
    archive/            # Deprecated — do not ship
```

## Folder Rules

| Rule | Detail |
|------|--------|
| **One scene per file** | No multi-purpose mega-artboards |
| **Version in filename** | `kj-illustration-{family}-{scene}-v1.0.svg` |
| **Master = SVG** | Raster derived for web |
| **seasonal/** | Auto-review quarterly — move expired to `archive/` |
| **mascot/** | Must pass mascot approval before any other folder imports |

## Mapping to Code

| Asset path | Consumer |
|------------|----------|
| `empty/cart-clear.svg` | `EmptyStateIllustrated` |
| `categories/gaming.svg` | `CategoryCard` fallback |
| `hero/arrival.svg` | Homepage hero supporting |

*Web public path (when published):* `apps/web/public/illustrations/{family}/{name}.svg`

---

# Figma Organization

> **Full Figma system:** [12_FIGMA_SYSTEM.md](./12_FIGMA_SYSTEM.md) — pages, libraries, variables, Dev Mode.

Illustration-specific Figma structure mirrors the asset library:

```text
Figma · Khilona Junction Design System
  └── 📁 Illustrations
        ├── Families          # education, gift, collector, cars, …
        ├── Scenes            # Composed artboards per use case
        ├── Exports           # Export-ready frames (512, 1024, 1440)
        ├── Variants          # Light/dark, mascot/no-mascot
        └── Archive           # Deprecated — hidden from library publish
```

| Level | Contains |
|-------|----------|
| **Families** | Category icon set + scene components for that passion lane |
| **Scenes** | Empty, hero, editorial compositions |
| **Exports** | Slices named to match `kj-illustration-*` file convention |
| **Variants** | Component properties — not separate random files |
| **Archive** | Old seasonal — read-only reference |

**Handoff:** Export panel names must match asset library paths. Dev Mode links to § Export Formats above.

---

# Governance

| Action | Owner |
|--------|-------|
| New illustration family | Brand design |
| Mascot scene approval | Brand + [07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md) |
| AI-generated asset | Human QA + brand |
| Engineering integration | Design system — `@repo/ui/patterns/empty-state-illustrated` |
| CDN upload | Marketing ops / admin media |

---

# Versioning

| Version | Asset naming |
|---------|--------------|
| File pattern | `kj-illustration-{family}-{scene}-v{major}.{minor}.{svg\|avif}` |
| Breaking | Mascot proportion change — major bump |
| Minor | New pose in existing family |

---

# Future Expansion

| Initiative | Direction |
|------------|-----------|
| Lottie library | Mascot states — [08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md) |
| Indic editorial | Culturally specific **objects** — not stereotype characters |
| AR station | Platform on floor — opt-in |
| Sticker pack | Icon-only mascot — packaging |
| Design tool library | Figma shared components — [12_FIGMA_SYSTEM.md](./12_FIGMA_SYSTEM.md) |
| `Illustration` component | `@repo/ui` wrapper — [11_COMPONENT_LIBRARY.md](./11_COMPONENT_LIBRARY.md) |

---

*Khilona Junction Illustration System v1.1 — extends [02_BRAND_GUIDELINES.md §16](./02_BRAND_GUIDELINES.md#16-illustration-style). Includes asset library paths and Figma organization.*
