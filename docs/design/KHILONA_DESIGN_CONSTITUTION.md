# Khilona Junction — Design Constitution

**Status:** Source of truth  
**Applies to:** All UI — storefront, marketing, shared patterns  
**Admin:** Separate enterprise system (see Dual Systems)

> If any brand, EDS, or token doc conflicts with this constitution, **this document wins**.

---

## Primary goal

The product must **never look AI-generated**.

Avoid generic layouts, repetitive cards, identical sections, default shadcn chrome, and template appearance. Every page should feel intentionally designed by a senior product designer.

---

## Design philosophy

Every section must answer:

1. **Why does this exist?**
2. **What emotion should it create?**
3. **What action should the user take?**
4. **How does it fit our railway identity?** (storefront only)

Do not build UI because it is common. Every component must have purpose.

---

## Brand

| | |
|--|--|
| Brand | Khilona Junction |
| Theme | Premium · Warm · Modern · Playful · Editorial · Luxury Retail · Railway Inspired |
| Never | Childish · Cartoonish |

---

## Dual design systems

### Customer storefront

- Warm cream / off-white backgrounds
- **Khilona Yellow** (`#FFD400`) as accent — never everywhere
- Premium editorial retail
- Railway-inspired branding
- Emotion-driven shopping

### Admin panel

- Enterprise SaaS
- Neutral backgrounds (`#FAFAFA` / `#F8F9FB`)
- White soft surfaces
- Yellow used **only** as accent (active nav, primary buttons, charts)
- Data-first, productivity-focused
- **No** railway theme, **no** playful illustrations

These systems intentionally look different while sharing brand colors and typography where practical. Admin overrides live in `apps/admin/app/admin-theme.css` (`html[data-app="admin"]`).

---

## Color system (storefront)

| Role | Direction |
|------|-----------|
| Accent | Khilona Yellow `#FFD400` — emphasis, CTAs, highlights |
| Backgrounds | Warm cream, off-white, soft neutral |
| Cards | White, very subtle elevation |
| Text | Near black |
| Secondary text | Warm gray |
| Joy (orange) | Supporting warmth / sale energy — **not** the default chrome |
| Trust (navy) | Confidence, links, secondary chrome |

Yellow is for emphasis, never everywhere.

---

## Consistency locks

One spacing system · one typography system · one corner-radius system · one shadow system · one animation language · one color language.

Never mix styles across sections.

---

## Anti-AI rules

Never generate:

- Three identical feature cards
- Fake dashboards
- Empty white cards
- Random gradients / purple meshes
- Glassmorphism everywhere
- Huge glowing blobs
- Overused hero layouts
- Center-aligned everything
- Floating decorative pills
- Generic CTA sections
- Meaningless icons

Every section should have a **unique layout**.

---

## Layout (homepage rhythm)

Alternate layouts — example rhythm:

Hero → Editorial cards → Horizontal journey → Category campaigns → Brands → Collections → Testimonials → Newsletter → Footer

No repeated grids. Multiple product rails must not be clones — differentiate (editorial strip vs dense carousel vs campaign poster).

---

## Typography

- Maximum two headline lines
- Readable line lengths
- Excellent hierarchy
- Generous spacing
- Editorial feel
- Prefer Manrope (display) + refined sans; avoid looking like default Inter+shadcn chrome

---

## Animation

Animation should communicate. Never decorate.

Prefer Framer Motion / CSS; GSAP only when needed. GPU-accelerated transforms. Avoid JS scroll listeners — use IntersectionObserver, Motion `useScroll`, or CSS scroll animations. Calm and premium.

---

## Performance

Target: Lighthouse 95+ · LCP &lt; 2.5s · CLS &lt; 0.1

Lazy-load below the fold · `next/image` · dynamic imports · code splitting · Server Components by default · Client Components only when necessary · minimize bundle · avoid hydration mismatches.

---

## CMS

Every marketing section should be configurable from admin. No hardcoded marketing content when CMS fields exist.

Admin manages: titles, subtitles, images (desktop/tablet/mobile), links, CTA, order, visibility, scheduling, themes, background, animation, SEO.

---

## Responsive

Design desktop, tablet, and mobile individually. Never simply shrink desktop layouts.

---

## Accessibility

Keyboard navigation · focus states · ARIA · WCAG AA · readable type · high contrast.

---

## Code quality

Reusable components · small files · composition over duplication · strict TypeScript · no magic numbers · no duplicated styles · enterprise architecture.

---

## Quality checklist (before UI is complete)

- [ ] Does it feel handcrafted?
- [ ] Does it match this design system?
- [ ] Is there unnecessary decoration?
- [ ] Can whitespace improve hierarchy?
- [ ] Is there a better layout than a standard grid?
- [ ] Are animations meaningful?
- [ ] Is the page fast?
- [ ] Does it look premium?
- [ ] Does it look like a modern retail brand instead of an AI template?

If any answer is no, redesign before finishing.

---

## Skill workflow

Inspirations (Emil Kowalski, Apple, Taste v2, Impeccable) are encoded as **project skills** under `.cursor/skills/`. Use `impeccable-workflow` as the final review layer (`/audit` → `/polish` → `/optimize` → `/harden`). Never copy external frameworks blindly — this constitution wins.

---

## Final goal

Every page belongs to one cohesive product. Premium identity inspired by luxury retail and modern product design, with Khilona Junction’s railway theme on the storefront. Prioritize performance, maintainability, accessibility, scalability, and production readiness above visual effects.
