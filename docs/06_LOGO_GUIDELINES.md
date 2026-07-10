# Khilona Junction — Logo Guidelines

**Official Logo System & Usage Standards**

*Version 1.0*

---

## Document Authority

| Document | Role |
|----------|------|
| **[VISION.md](./VISION.md)** | Brand positioning, premium standards, railway philosophy |
| **[02_BRAND_GUIDELINES.md](./02_BRAND_GUIDELINES.md)** | Logo summary (§8), brand story, voice — *parent reference* |
| **[03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md)** | Spacing, radius, shadow tokens for logo placement |
| **[04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md)** | Wordmark-adjacent type rules — Manrope, Inter |
| **[05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md)** | Logo color pairings — joy orange, trust navy |
| **06_LOGO_GUIDELINES.md** (this document) | **Complete logo system** — construction, variants, usage, governance |
| **[07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md)** | Train character detail — expressions, poses, animation |

**Rules:**

1. If this document conflicts with **VISION.md**, VISION wins.
2. **Mascot character behaviour** → [07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md). This document covers the **logo lockup**; the mascot doc covers the **character**.
3. **Color hex and palette strategy** → [05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md). Reference only — do not duplicate hex tables.
4. **Font families** → [04_TYPOGRAPHY.md §2](./04_TYPOGRAPHY.md#2-font-selection). Logo wordmark is a **custom logotype** — never re-typeset in Manrope or Inter.

**Audience:** Designers, marketers, frontend engineers, vendors, AI agents.

**Master asset:** `apps/web/public/logo.png` · `apps/admin/public/logo.png` · Component: `packages/ui/src/patterns/brand-logo.tsx`

---

# 1. Brand Identity

| Property | Value |
|----------|-------|
| **Brand name** | Khilona Junction |
| **Tagline** | The Station of Joy |
| **Position** | India's Premium Toy & Collectibles Destination |
| **Archetype** | Magician + Caregiver — measured delight, not chaos |

The logo is the **first trust signal**. It must read as a premium retail brand for all ages — parents, collectors, gift buyers — never as a discount toy warehouse or children's cartoon channel.

*Brand identity depth: [02_BRAND_GUIDELINES.md §1–5](./02_BRAND_GUIDELINES.md)*

---

# 2. Logo Philosophy

## Core Beliefs

| Belief | Application |
|--------|-------------|
| **Premium over playful** | Refined lockup; mascot is confident, not babyish |
| **Railway is grammar** | Train mark carries journey metaphor — not decoration |
| **Restraint** | One logo per viewport; no logo wallpaper |
| **Consistency** | Single master asset — no departmental variants |
| **Clarity at every size** | Legible from favicon to billboard |

## What the Logo Communicates

1. **Joy** — warm orange train, gentle smile
2. **Trust** — navy wordmark, stable horizontal lockup
3. **Journey** — forward-facing train, station ribbon tagline
4. **India, world-class** — modern vector quality, not vintage circus

## Railway in the Logo

The train is **brand language**, not theme-park scenery. The logo establishes the metaphor that UX copy and motion extend — platforms, arrivals, journey — without turning every surface into a diorama.

*Railway philosophy: [02_BRAND_GUIDELINES.md §21](./02_BRAND_GUIDELINES.md#21-railway-design-language)*

---

# 3. Logo Story

Every great Indian city has a station where journeys begin. **Khilona Junction** reimagines that station for digital commerce — a place where families, collectors, and gift buyers **arrive with confidence**.

The logo encodes that story in three elements:

| Element | Narrative |
|---------|-----------|
| **Smiling train** | Friendly guide — reliable, on time, premium |
| **KHILONA JUNCTION wordmark** | The station name — authoritative, navy, confident |
| **"The Station of Joy" ribbon** | The promise — warmth without chaos |

The lockup says: *You have arrived somewhere special. Your journey starts here.*

*Brand story: [02_BRAND_GUIDELINES.md §3](./02_BRAND_GUIDELINES.md#3-brand-story)*

---

# 4. Logo Construction

## Lockup Anatomy

```
┌─────────────────────────────────────────────────────┐
│  [Train mark]   KHILONA JUNCTION                      │
│                 ═══════════════════                   │
│                 The Station of Joy  (ribbon/tagline)  │
└─────────────────────────────────────────────────────┘
```

| Zone | Description |
|------|-------------|
| **A — Train mark** | Orange locomotive with railway smile; navy undercarriage/wheels |
| **B — Wordmark** | Custom "KHILONA JUNCTION" logotype — uppercase, navy |
| **C — Tagline ribbon** | "The Station of Joy" — supportive, subordinate to wordmark |

## Proportional Relationships

| Relationship | Rule |
|--------------|------|
| Train height : wordmark cap height | ~1 : 1 to 1.2 : 1 |
| Wordmark : tagline | Wordmark always dominant; tagline ≤ 40% of wordmark visual weight |
| Horizontal lockup | Train left-aligned; wordmark vertically centred to train boiler |
| Optical balance | Train face (smile) aligns toward wordmark — connection, not isolation |

**Design note:** The master PNG is the construction reference until vector source files are exported. Do not rebuild proportions by eye.

---

# 5. Grid System

Logo construction uses a **modular grid** for export and placement alignment.

| Grid unit | Definition |
|-----------|------------|
| **Base unit (x)** | Height of the capital "K" in KHILONA |
| **Lockup width** | ~14–16x (horizontal primary) |
| **Lockup height** | ~6–8x |
| **Train mark width** | ~5–6x |

## Alignment

| Element | Grid rule |
|---------|-----------|
| Wordmark baseline | Sits on horizontal grid line 4x from bottom |
| Tagline ribbon | Centred under wordmark; 1x gap below |
| Train wheels | Sit on shared baseline with wordmark bottom edge |
| Clear space | 1x minimum on all sides — see §6 |

**Engineering note:** When placing logo in header (`BrandLogo`), use `object-contain` and tokenised max-height — never crop the lockup.

---

# 6. Safe Area

**Clear space = height of the "K" in KHILONA** on all four sides.

| Rule | Detail |
|------|--------|
| Minimum isolation | 1× K-height |
| No intrusion | Text, buttons, photography, borders |
| On photography | Increase to 1.5× K-height + scrim if needed |
| Co-branding | 2× K-height between Khilona Junction and partner logo |

```
        ← 1x →
    ┌───────────────────┐
  ↑ │                   │
 1x │      LOGO         │
  ↓ │                   │
    └───────────────────┘
```

---

# 7. Minimum Size

Below minimum size, switch variant — never shrink the full lockup until illegible.

| Context | Minimum width | Variant |
|---------|---------------|---------|
| **Digital header** | 120px | Horizontal primary |
| **Footer** | 100px | Horizontal or wordmark |
| **Email header** | 140px | Horizontal primary |
| **Print** | 30mm | Horizontal primary |
| **Favicon / app mark** | 16px display | **Icon only** — never full lockup |
| **Social avatar** | 48px | Icon only |

**Legibility test:** At minimum size, wordmark strokes and train smile must remain distinguishable. If not → icon only.

*Summary also in [02_BRAND_GUIDELINES.md §8](./02_BRAND_GUIDELINES.md#8-logo-system)*

---

# 8. Maximum Size

| Context | Guidance |
|---------|----------|
| **Homepage hero** | Logo may appear large in marketing hero — max once per session |
| **Billboard / OOH** | Full lockup; maintain clear space ratio |
| **Never** | Logo larger than hero product photography on PDP |
| **Never** | Full-screen logo splash on every app launch |

**Rule:** The logo introduces the brand; **products** are the hero on commerce pages.

---

# 9. Logo Variations

## Variation Matrix

| Variant | Composition | Primary use |
|---------|-------------|-------------|
| **Primary** | Train + wordmark + tagline ribbon | Header, login, email, packaging |
| **Horizontal** | Train left, wordmark right (may omit ribbon in tight spaces) | Nav bar, admin sidebar |
| **Vertical** | Train above wordmark | Posters, narrow splash, print stacks |
| **Icon only** | Train mark without text | Favicon, PWA, app icon, watermark |
| **Wordmark only** | Text without train | Co-brand layouts where mascot competes |
| **Badge** | Circular or round seal with train icon | Packaging sticker, wax seal style print |
| **Monochrome dark** | Single color `#1A1A1A` | Emboss, light backgrounds, fax |
| **Monochrome light** | Single color `#FFFFFF` | Dark backgrounds, photography scrims |
| **Outline** | Stroke-only for special print | Laser etch, vinyl — **vendor approval** |
| **Dark background** | Full color on trust navy / midnight | Dark mode marketing, event screens |
| **Light background** | Full color on cloud / snow | Default digital |
| **Transparent** | PNG with alpha | Overlays, app UI — verify contrast |

*Production exports:* Derive from master PNG as vector system matures. Until then, use master asset with variant cropping guidelines — do not redraw.

## When to Use Each

| Scenario | Variant |
|----------|---------|
| Storefront header | Horizontal primary, `max-h-12` |
| Admin sidebar collapsed | Icon only `max-h-8` |
| Checkout | Wordmark or horizontal — **no animated mascot** |
| Partner co-brand | Wordmark only + partner logo at equal visual weight |
| Merch embroidery | Monochrome or simplified icon |

---

# 10. Responsive Logo

## Desktop (≥ 1024px)

| Property | Standard |
|----------|----------|
| Variant | Horizontal primary |
| Placement | Header left; links to home |
| Max height | 48px (`max-h-12` in `BrandLogo`) |
| Tagline ribbon | Visible in full lockup asset |

## Tablet (768px – 1023px)

| Property | Standard |
|----------|----------|
| Variant | Horizontal; may use asset without ribbon if tight |
| Max height | 40–48px |
| Clear space | Maintain 1× K-height from nav items |

## Mobile (< 768px)

| Property | Standard |
|----------|----------|
| Variant | Horizontal compact or icon + short wordmark crop |
| Max height | 32–40px |
| Rule | Logo must not consume > 20% of header height |

## Favicon

| Asset | Path | Sizes |
|-------|------|-------|
| Favicon | `apps/web/public/favicon.png` | 32×32, 48×48 |

Train face must read at 16×16 — simplify to icon silhouette if needed.

## PWA / App Icon

| Property | Value |
|----------|-------|
| Canvas | 512×512 / 1024×1024 |
| Inset | 12% safe margin |
| Content | Icon only — centred train |
| Background | `surface-cloud` or `trust-700` — not busy gradients |
| Corners | Follow platform mask (iOS squircle, Android adaptive) |

## App Usage

| Screen | Logo |
|--------|------|
| Splash (future) | Icon only, gentle fade — 1s max |
| Nav bar | Icon only or horizontal |
| Settings | Horizontal, small |

---

# 11. Railway Smile Symbol

The **railway smile** is the curved front face of the locomotive — the mascot's default expression in the logo.

## Meaning

| Aspect | Meaning |
|--------|---------|
| **Smile curve** | Welcome, warmth, approachability |
| **Forward orientation** | Progress, journey, arrival |
| **Orange boiler** | Joy accent — energy without aggression |
| **Eyes (if present)** | Calm, forward-looking — not cartoon googly eyes |

The smile is a **trust + joy** signal compressed into a single mark — recognisable at favicon size.

## Construction

| Principle | Rule |
|-----------|------|
| Curve | Single smooth arc — no zigzag "mouth" |
| Symmetry | Bilateral — slight asymmetry only for forward motion feel |
| Proportion | Smile width ≈ 60–70% of boiler front |
| Integration | Smile is part of train geometry — not a sticker pasted on |

## When to Use

| Context | Use smile symbol |
|---------|------------------|
| Logo lockup | Always (default mark) |
| Favicon / app icon | Simplified smile silhouette |
| Packaging seal | Icon only |
| Loading indicator | Animated train retains smile — see [07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md) |
| Social avatar | Icon only |

## When NOT to Use

| Context | Why |
|---------|-----|
| Isolated smile without train body | Incomplete mark — reads as emoji |
| Smile as repeating pattern | Theme-park decoration |
| Smile on every UI button | Dilutes brand |
| Distorted / winking smile | Childish — off-brand |
| Smile over product photography at large scale | Competes with merchandise |

**Trademark note:** The railway smile + train silhouette combination is the protectable brand mark. Treat as single unit.

---

# 12. Color Usage

> **Complete palette:** [05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md) · **Brand summary:** [02_BRAND_GUIDELINES.md §10](./02_BRAND_GUIDELINES.md#10-color-system)

## Logo Color Roles

| Logo part | Color role | Token |
|-----------|------------|-------|
| Train boiler / joy areas | Joy orange | `joy-500` `#F97316` |
| Train accents, wheels | Trust navy | `trust-700` `#1E3A8A` |
| Wordmark | Trust navy | `trust-700` / `trust-800` |
| Tagline ribbon | Navy text on light ribbon or inverse | Context-dependent |
| Monochrome knockouts | Ink or white | `surface-ink` / `#FFFFFF` |

## Background Pairings

| Background | Logo version |
|------------|--------------|
| `surface-cloud` `#FAFAF8` | Full color — **default** |
| `surface-snow` `#FFFFFF` | Full color |
| `trust-700` / midnight | Full color or monochrome light |
| Busy photography | Scrim + monochrome light |
| `joy-500` solid | **Avoid** — use cloud/snow header instead |

## Rules

- Do not recolour train to non-brand hues (pink, green brand campaigns without approval)
- Do not apply gradients to logo
- Orange in logo matches CTA orange — system consistency

---

# 13. Typography Usage

> **Complete type system:** [04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md)

## Wordmark vs UI Typography

| Context | Type treatment |
|---------|----------------|
| **Logo wordmark** | Custom logotype — **do not re-typeset** |
| **Tagline in lockup** | Part of logo artwork — not Manrope/Inter |
| **Adjacent nav text** | Inter 14px/500 — [04_TYPOGRAPHY.md §3](./04_TYPOGRAPHY.md#3-type-scale) |
| **Marketing headline near logo** | Manrope `font-display` |

## Rules

| ✅ Do | ❌ Don't |
|-------|---------|
| Use logo PNG/SVG as single image | Rebuild "KHILONA JUNCTION" in Manrope |
| Match nav weight to UI system | Put tagline in separate script font |
| Keep tagline subordinate | Add second tagline line in UI |

---

# 14. Incorrect Usage

| Violation | Example | Why wrong |
|-----------|---------|-----------|
| **Stretch** | Wide or tall distortion | Breaks premium craft |
| **Rotate** | Tilted logo | Disorienting; breaks station metaphor |
| **Shadow** | Drop shadow on logo | Cheapens; use surface contrast instead |
| **Outline** | Heavy stroke added in UI | Not in brand artwork |
| **Glow** | Neon glow, outer glow filters | Marketplace / gaming aesthetic |
| **Wrong colors** | Pink train, red wordmark | Breaks recognition |
| **Wrong backgrounds** | Orange header + orange train | No contrast |
| **Low resolution** | Upscaled blurry PNG | Untrustworthy |
| **Busy photo, no scrim** | Illegible wordmark | Fails accessibility |
| **Recreated fonts** | Designer re-draws wordmark | Inconsistent |
| **Animation on logo** | Bouncing logo in header | Childish — mascot doc governs motion contexts |
| **Multiple logos per screen** | Header + hero + footer huge | Clutter |

---

# 15. Print Guidelines

| Property | Standard |
|----------|----------|
| Colour mode | CMYK conversion from brand orange + navy — vendor proof required |
| Minimum size | 30mm width horizontal lockup |
| Paper | White or craft kraft — [02_BRAND_GUIDELINES.md §22](./02_BRAND_GUIDELINES.md#22-marketing-style) |
| Clear space | 1× K-height — scale with print size |
| Resolution | Vector preferred; 300 DPI raster minimum at final size |
| Monochrome | Use when single-colour print — §9 |

---

# 16. Packaging Usage

| Placement | Variant | Size |
|-----------|---------|------|
| Box exterior top | Horizontal or icon stamp | 40–60mm |
| Tissue seal | Badge / icon only | 40mm round |
| Thank-you card | Horizontal small | 25mm |
| Collector rigid box | Emboss monochrome or foil navy | Premium tier only |

*Unboxing flow: [02_BRAND_GUIDELINES.md §22 — Packaging](./02_BRAND_GUIDELINES.md#22-marketing-style)*

**Rule:** Packaging logo supports the **opening experience** — never larger than the product hero on the box.

---

# 17. Social Media Usage

| Platform | Variant | Notes |
|----------|---------|-------|
| Profile avatar | Icon only | Centred train, 12% inset |
| Cover / banner | Horizontal on cloud background | Products may flank — logo not centre giant |
| Instagram post | Small logo corner watermark | Bottom-right, 8% width max |
| Stories | Icon + wordmark in first frame only | Product full-bleed after |

**Never:** Meme templates with distorted logo. **Never:** Logo as full-screen story background.

---

# 18. Merchandise Usage

| Item | Treatment |
|------|-----------|
| Tote bag | Monochrome navy on natural cotton |
| Mug | Icon only, one side |
| Sticker sheet | Icon + wordmark variants at regulated sizes |
| Staff uniform | Embroidered icon only — chest left |

Merch must feel **quality goods**, not freebie junk — align with [02_BRAND_GUIDELINES.md §32](./02_BRAND_GUIDELINES.md#32-future-expansion).

---

# 19. Invoice Usage

| Element | Standard |
|---------|-------|
| Placement | Top centre |
| Variant | Horizontal primary |
| Max width | 120px digital |
| Colour | Full color on white |
| Accent | Trust navy for line items — not logo recolour |

---

# 20. Email Usage

| Element | Standard |
|---------|-------|
| Width | 600px max email column |
| Logo | Centred horizontal, 140px width |
| Link | Logo links to homepage |
| Alt text | `Khilona Junction — The Station of Joy` |
| Background | White or `#FAFAF8` |

**Transactional emails:** Logo only in header — one CTA below. *Email typography: [04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md)*

---

# 21. App Usage

| Context | Standard |
|---------|----------|
| Header | `BrandLogo` component — `variant="full"` or `"mark"` |
| `src` | `/logo.png` — do not hotlink external CDN without asset control |
| Alt | `Khilona Junction` — required |
| Dark mode (future) | Swap to light monochrome on dark header |
| Admin | Same asset — consistency across surfaces |

**Component reference:** `packages/ui/src/patterns/brand-logo.tsx`

---

# 22. Accessibility

| Requirement | Logo application |
|-------------|------------------|
| **Alt text** | Always on `<img>` — descriptive, not "logo" alone |
| **Contrast** | Wordmark on background ≥ 4.5:1 — verify on non-cloud backgrounds |
| **Focus** | When logo is link, visible focus ring — [05_COLOR_SYSTEM.md §9](./05_COLOR_SYSTEM.md#9-accessibility) |
| **Touch target** | Logo link area ≥ 44×44px even if mark is smaller |
| **Motion** | Logo itself static in header — no animated GIF logo |
| **Screen readers** | `aria-label` on home link: "Khilona Junction home" |

---

# 23. Versioning

| Version | Description |
|---------|-------------|
| **v1.0** | Orange train + navy wordmark + tagline ribbon — current master PNG |
| **Future v1.1** | Vector master + exported variant kit |
| **Future v2.0** | Only with rebrand approval — breaking change |

Document logo version in asset metadata when vector kit ships.

---

# 24. Governance

| Action | Owner |
|--------|-------|
| Logo asset update | Brand + design system |
| New variant creation | Brand designer |
| Partner co-brand lockup | Marketing + brand approval |
| Engineering placement | Frontend — must use `BrandLogo` or approved asset path |
| Vendor print files | Marketing sends approved PDF/SVG only |

## Asset Checklist (New Export)

| # | Check |
|---|-------|
| 1 | Matches master proportions |
| 2 | Clear space documented |
| 3 | Full color + mono + dark bg versions |
| 4 | Favicon tested at 16px |
| 5 | This document updated if new variant added |

---

# 25. Approval Process

| Request type | Approvers | Turnaround |
|--------------|-----------|------------|
| Digital placement (standard header) | Design system — self-serve | Immediate |
| Marketing campaign custom layout | Brand + marketing | 2–3 business days |
| Co-brand / sponsor lockup | Brand + legal | 5+ business days |
| Merchandise / print foil | Brand + vendor proof | Before production run |
| Logo modification | Founder + brand — **exception only** | Case by case |

**Reject if:** Distorts proportions, adds effects, uses off-palette colours, or places on busy backgrounds without scrim.

---

## Appendix: Asset Inventory

| File | Location | Use |
|------|----------|-----|
| `logo.png` | `apps/web/public/`, `apps/admin/public/` | Master lockup |
| `favicon.png` | `apps/web/public/` | Browser tab |
| `BrandLogo` | `@repo/ui/patterns/brand-logo` | React usage |

---

*Khilona Junction Logo Guidelines v1.0 — extends [02_BRAND_GUIDELINES.md §8](./02_BRAND_GUIDELINES.md#8-logo-system)*
