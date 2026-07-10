# Khilona Junction — Mascot Guidelines

**Premium Smiling Train — Character System & Usage Standards**

*Version 1.0*

---

## Document Authority

| Document | Role |
|----------|------|
| **[VISION.md](./VISION.md)** | Animation philosophy, premium positioning, railway metaphor |
| **[02_BRAND_GUIDELINES.md](./02_BRAND_GUIDELINES.md)** | Mascot summary (§9), railway language (§21), motion language (§18) |
| **[03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md)** | Motion tokens, spacing, z-index |
| **[04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md)** | Copy paired with mascot moments |
| **[05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md)** | Character color rules — joy orange, trust navy |
| **[06_LOGO_GUIDELINES.md](./06_LOGO_GUIDELINES.md)** | Logo lockup vs character illustration |
| **07_MASCOT_GUIDELINES.md** (this document) | **Complete mascot system** — personality, expressions, poses, animation, governance |
| **[08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md)** | Motion implementation — durations, easing, component choreography |

**Rules:**

1. Mascot **in the logo** → [06_LOGO_GUIDELINES.md](./06_LOGO_GUIDELINES.md). This document covers the **character** in product UI, marketing, and illustration.
2. **Motion timing and easing** → [08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md). Reference only in §12.
3. **Color hex** → [05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md). Reference only in §11.
4. **Frequency cap:** If the user has seen the mascot **twice in one session**, stop. — [02_BRAND_GUIDELINES.md §9](./02_BRAND_GUIDELINES.md#9-mascot-guidelines)

**Audience:** Illustrators, motion designers, product designers, engineers, marketers, AI agents.

---

# 1. Mascot Philosophy

## What the Mascot Is

The Khilona Junction train is a **premium brand character** — a friendly, reliable guide through the station of commerce. It embodies:

| Metaphor | Character expression |
|----------|---------------------|
| **Journey** | Forward motion along tracks |
| **Arrival** | Pulling into platform — discovery, order success |
| **Reliability** | On time, calm, never frantic |
| **Joy** | Warm smile — not slapstick |

## What the Mascot Is Not

| ❌ Not | Why |
|--------|-----|
| Cartoon mascot zoo | We're one character, bounded frequency |
| Thomas the Tank Engine | No IP confusion; original design |
| Baby choo-choo | All-ages premium — collectors matter |
| Theme-park conductor | Railway is grammar, not costume |
| Clippy-style helper | Never intrusive on every screen |

## Design North Star

Think **premium character systems** — the craft of LEGO packaging personality, Nintendo's restrained charm, Disney's warmth with discipline, Pixar's appeal without infantilising adults — **without copying any of them**. Khilona Junction's train is **original**: modern vector, orange + navy, railway smile, measured motion.

## Railway Alignment

> Railway is brand language, NOT decoration, NOT theme park, NOT cartoon.

The mascot appears where the **journey narrative** needs a face: arrival, waiting, empty platform, success. It does not appear on every product tile.

---

# 2. Personality

## Character Profile

| Attribute | Description |
|-----------|-------------|
| **Name** | Unnamed in copy — "our train" or implicit. Never a cutesy name like "Chuggy" |
| **Age feel** | Young-adult energy — enthusiastic but composed |
| **Voice** | Silent in UI — expression only. Copy carries voice ([02_BRAND_GUIDELINES.md §6](./02_BRAND_GUIDELINES.md#6-brand-voice)) |
| **Role** | Station guide + delivery companion |
| **Archetype** | Caregiver + Explorer — safe passage to joy |

## Personality Spectrum

```
Childish ○────────●──────○ Corporate
Cheap    ○────────────●──○ Luxury
Shy      ○────●──────────○ Aggressive
                 ↑
          Khilona Junction
```

---

# 3. Character Traits

| Trait | Visual / behavioural signal |
|-------|----------------------------|
| **Friendly** | Open smile, soft eye shape, welcoming posture |
| **Reliable** | Level horizon, steady speed, on-rails |
| **Modern** | Clean geometry, flat colour + subtle shading — no sketchy lines |
| **Premium** | Refined proportions — larger boiler, smaller cute ratio |
| **Curious** | Slight head tilt — empty states only |
| **Helpful** | Carrying gift/package poses — marketing |
| **Calm under load** | Working expression — not stressed sweat drops |
| **Celebratory** | Measured joy — no confetti explosion from chimney |

## Anti-Traits (Never)

Winking, crying, angry, sarcastic, hyper-bouncing, whistling anthropomorphism, steam hearts, exaggerated anime eyes.

---

# 4. Expressions

Each expression maps to **user emotional state** — not random decoration.

| Expression | Face / body | User moment | Frequency |
|------------|-------------|-------------|-----------|
| **Happy** (default) | Gentle smile, eyes forward | Logo, general brand | High (static) |
| **Thinking** | Eyes up-right, neutral smile | Filter empty, "finding platforms" | Low |
| **Celebrating** | Brighter smile, subtle glow | Order success, wishlist milestone | Once per flow |
| **Sleeping** | Closed eyes, small zzz smoke | Late-night empty browse (optional Easter egg) | Rare |
| **Surprised** | Eyes wider, smile intact — not shock horror | Unexpected restock alert | Rare |
| **Confused** | Head tilt, one eyebrow (subtle) | 404, wrong turn | Once per session |
| **Loading / Working** | Calm face, motion in wheels/smoke | Skeleton replacement, progress | As needed |
| **Greeting** | Small wave from cabin (if illustrated) | Onboarding, first visit modal | Once per user |

**Rule:** Maximum **one expressive deviation** from default per screen. Default smile is the workhorse.

---

# 5. Pose Library

Poses are **illustration exports** — consistent camera angle (3/4 front), consistent lighting.

| Pose | Description | Use |
|------|-------------|-----|
| **Standing** | Stationary on track, facing viewer 3/4 | Logo-adjacent hero, about page |
| **Moving** | Wheel blur subtle, horizontal motion lines | Loading, journey tracking |
| **Arriving** | Entering from left, platform ahead | Homepage hero, new arrivals campaign |
| **Waving** | One cabin gesture — minimal | Greeting, onboarding |
| **Carrying gift** | Box on flatcar or in cabin | Gift guide, festival marketing |
| **Holding toys** | Abstract toy shapes — not specific IP | Seasonal editorial |
| **Reading** | Scroll/map in cabin | Buying guides, Learning Lab |
| **Delivering package** | Parcel on flatcar | Shipping emails, tracking |
| **Shopping** | Small bag, platform context | Cart abandonment (gentle, not guilt) |
| **Celebration** | Confetti-free — raised smoke = joy puff | Order success only |

## Pose Rules

| Rule | Detail |
|------|--------|
| Camera | 3/4 front — consistent across library |
| Ground | Always on tracks or platform — never flying |
| Scale | Train is subject — not dwarfed by giant toys |
| Shadows | Soft, warm-neutral — match product photography |
| Line weight | Consistent stroke if outlined; prefer filled vector |

---

# 6. Animation States

> **Timing & easing:** [08_MOTION_SYSTEM.md §22](./08_MOTION_SYSTEM.md#22-mascot-animation)

| State | Motion description | Duration | Loop |
|-------|-------------------|----------|------|
| **Idle** | Subtle smoke wisps; wheels still | — | Optional 3s ambient |
| **Walk** | Horizontal translate along track | 250ms/step | While loading |
| **Bounce** | **Avoid** — use walk only | — | — |
| **Arrival** | Decelerate into platform; smoke settle | 400ms | Once |
| **Departure** | Accelerate left-to-right off screen | 300ms | Once |
| **Loading** | Progress fills track behind train | Sync to load | Until complete |
| **Success** | Short arrival + happy expression hold | 400ms → static | Once |
| **Error** | **Static confused illustration** — no frantic animation | — | — |
| **404** | Curious pose at empty platform | Static or 250ms fade-in | Once |
| **Empty cart** | Train at clear platform | Static | — |
| **Wishlist** | Small heart from cabin — **optional**, once | 300ms | Once |
| **Checkout** | **No mascot** during payment — trust UI only | — | — |
| **Order success** | Arrival + celebrating expression | 400ms | Once |

## Session Frequency Cap

| Count | Action |
|-------|--------|
| 0–2 mascot moments | Allowed if context-appropriate |
| 3+ | Remove mascot from lower-priority slots |

---

# 7. Usage

## By Surface

| Surface | Mascot? | Variant | Notes |
|---------|---------|---------|-------|
| **Homepage hero** | ✅ One moment | Arriving or standing | Max 1 per viewport — [02_BRAND_GUIDELINES.md §29](./02_BRAND_GUIDELINES.md#29-homepage-philosophy) |
| **Header** | Logo only | Smile in lockup | No animated mascot in nav |
| **Footer** | Optional small static | Icon scale | Often omit |
| **404** | ✅ | Confused @ empty platform | |
| **Empty states** | ✅ | Context pose | Cart, wishlist, search |
| **Loading** | ✅ | Walk on track OR skeleton | Prefer skeleton if >3s |
| **Marketing** | ✅ | Pose library | Editorial campaigns |
| **Packaging** | ✅ Seal only | Icon | 40mm sticker |
| **App splash** | Optional | Icon fade | 1s max |
| **Emails** | Logo lockup | Static | Transactional header |
| **Checkout** | ❌ | — | Clarity over charm |
| **Error alerts** | ❌ | — | Clear UI + copy |
| **Admin** | ❌ | — | Data density |
| **Product cards** | ❌ | — | Product is hero |

## By Journey Stage

| Stage | Railway copy | Mascot |
|-------|--------------|--------|
| Discovery | "New Arrivals" | Optional hero |
| Consideration | — | No |
| Cart | — | Empty cart only |
| Checkout | — | No |
| Post-purchase | "Your journey" | Tracking optional subtle |
| Success | "You've arrived" | Celebrating — once |

---

# 8. Do's

| # | Do |
|---|-----|
| 1 | Use mascot to **clarify state** (empty, loading, success) |
| 2 | Keep **modern vector** style consistent |
| 3 | Pair with **warm copy** — Brand voice |
| 4 | Respect **reduced motion** — static fallback |
| 5 | Use **joy orange + trust navy** only |
| 6 | Limit to **2 appearances per session** |
| 7 | Align motion with **track metaphor** |
| 8 | Export **WebP/AVIF** for web illustrations |
| 9 | Provide **meaningful alt text** for illustration images |
| 10 | Coordinate with **logo** — same smile geometry |

---

# 9. Don'ts

| # | Don't |
|---|--------|
| 1 | Put mascot on every product card |
| 2 | Animate mascot in header |
| 3 | Use sound effects (whistle, chug) |
| 4 | Bounce, spin, or confetti on add-to-cart |
| 5 | Show mascot panicking on errors |
| 6 | Use vintage circus / steam-punk styling |
| 7 | Clone Thomas or other IP trains |
| 8 | Add speech bubbles with puns in checkout |
| 9 | Repeat mascot every scroll section |
| 10 | Use mascot in admin data tables |

*Also: [02_BRAND_GUIDELINES.md §21 — Railway Never](./02_BRAND_GUIDELINES.md#21-railway-design-language)*

---

# 10. Illustration Style

| Property | Standard |
|----------|----------|
| **Medium** | Vector (SVG preferred) or high-res raster |
| **Shading** | Flat colour + soft gradient on boiler only |
| **Outline** | None or 1px navy at small sizes — not thick cartoon |
| **Eyes** | Simple shapes — dot or soft oval |
| **Smoke** | 2–3 wisps max — not billowing clouds |
| **Wheels** | Navy, circular, subtle spokes |
| **Background** | Transparent or `surface-cloud` — not busy scenes |
| **Composition** | Max 3 elements — train, track, one prop |

*Illustration context: [02_BRAND_GUIDELINES.md §16](./02_BRAND_GUIDELINES.md#16-illustration-style)*

---

# 11. Color Rules

> **Complete palette:** [05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md)

| Character part | Color | Token |
|----------------|-------|-------|
| Boiler / body | Joy orange | `joy-500` / `joy-400` highlight |
| Cab, wheels, trim | Trust navy | `trust-700` |
| Windows | Light blue-white or mist | `surface-snow` |
| Smoke | Mist / white at 60% opacity | `neutral-200` |
| Cheeks | **No pink circles** | — |
| Highlights | `joy-300` | Subtle only |

**Rule:** Mascot illustration uses **brand colors only** — no rainbow livery, no campaign neons without approval.

---

# 12. Motion Rules

> **Complete motion system:** [08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md)

| Property | Value |
|----------|-------|
| Default easing | `brandEasing.delight` — no bounce |
| UI sync duration | 250ms (`brandMotion.delight`) |
| Loading loop max | 2s cycle |
| Movement axis | Horizontal along track — primarily X translate |
| GPU properties | `transform`, `opacity` only |
| Reduced motion | Static illustration — `getMotionProps()` pattern |

**Presets reference:** `@repo/ui/motion` — mascot-specific loops live in illustration/Lottie when added.

---

# 13. Accessibility

| Requirement | Mascot application |
|-------------|-------------------|
| **Decorative illustrations** | `alt=""` if adjacent text explains state |
| **Meaningful illustrations** | Alt describes state: "Train at empty platform — your cart is clear" |
| **Motion** | Honour `prefers-reduced-motion` — static image |
| **Flashing** | No strobing smoke or wheels |
| **Cognitive** | Mascot never replaces error explanation text |
| **Children** | Appeal without being the only visual language — parents must read clear UI |

---

# 14. Future Expansion

| Initiative | Direction |
|------------|-----------|
| **3D mascot** | Product unboxing AR — premium render, same proportions |
| **AR** | Track on floor leading to product — experimental, opt-in |
| **Mascot stickers** | Icon-only vinyl for packaging — §7 packaging |
| **Collectibles** | Die-cast Khilona Junction train — physical brand ambassador |
| **Packaging** | Embossed icon on rigid boxes |
| **Lottie library** | Exported animation states §6 — versioned |
| **Seasonal outfits** | **Discouraged** — scarf/hat only with brand approval; never Santa hat default |
| **Plush** | Premium quality only — not carnival prize |

**Rule:** Future formats inherit **same personality constraints** — not a separate "cute" plush style.

---

## Appendix: Expression Quick Reference

| Moment | Expression | Pose | Motion |
|--------|------------|------|--------|
| Logo | Happy | Standing | Static |
| Loading | Working | Moving | Walk + track fill |
| 404 | Confused | Standing @ empty platform | Fade-in |
| Empty cart | Curious | Clear platform | Static |
| Order success | Celebrating | Arriving | Arrival 400ms |
| Checkout | — | — | None |

---

## Appendix: Related Components

| Asset / code | Role |
|--------------|------|
| `logo.png` | Logo lockup includes mascot face |
| `BrandLogo` | Header — not full illustration |
| `@repo/ui/motion` | UI motion presets — not mascot loops yet |

---

*Khilona Junction Mascot Guidelines v1.0 — extends [02_BRAND_GUIDELINES.md §9](./02_BRAND_GUIDELINES.md#9-mascot-guidelines)*
