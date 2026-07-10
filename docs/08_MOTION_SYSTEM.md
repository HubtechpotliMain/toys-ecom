# Khilona Junction — Motion System

**Official Motion Language & Animation Standards**

*Version 1.0*

---

## Document Authority

| Document | Role |
|----------|------|
| **[VISION.md](./VISION.md)** | Animation philosophy (§23), performance budgets (§34), UI principles |
| **[02_BRAND_GUIDELINES.md](./02_BRAND_GUIDELINES.md)** | Motion language summary (§18), railway rules (§21) |
| **[03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md)** | Motion tokens — `motion.ts`, `brand-motion.ts` |
| **[04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md)** | Type does not animate except opacity/transform |
| **[05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md)** | Focus ring, state color transitions |
| **[07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md)** | Mascot animation states & frequency caps |
| **08_MOTION_SYSTEM.md** (this document) | **Complete motion system** — principles, choreography, governance |

**Rules:**

1. Motion communicates **quality** — cheap animation destroys premium perception ([VISION.md §23](./VISION.md#23-animation-philosophy)).
2. **Token values** → [03_DESIGN_TOKENS.md §11](./03_DESIGN_TOKENS.md#11-motion-tokens). Reference durations/easing; do not duplicate raw tables unnecessarily.
3. **Mascot-specific states** → [07_MASCOT_GUIDELINES.md §6](./07_MASCOT_GUIDELINES.md#6-animation-states).
4. **Performance is brand** — [02_BRAND_GUIDELINES.md §31](./02_BRAND_GUIDELINES.md#31-performance-as-brand).

**Audience:** Frontend engineers, motion designers, product designers, AI agents.

**Implementation reference:** `packages/config/tokens/motion.ts` · `brand-motion.ts` · `packages/ui/src/motion/index.ts` · `packages/ui/src/globals.css` (reduced motion)

---

# 1. Motion Philosophy

## Strategic Intent

Motion at Khilona Junction is **invisible craftsmanship** — felt, not noticed. Like a premium train arriving on time: smooth deceleration, no jolt, confidence in the transition.

| We are | We are not |
|--------|------------|
| Purposeful | Decorative |
| Fast | Sluggish |
| Calm | Bouncy |
| GPU-efficient | Layout-thrashing |
| Accessible | Motion-sickness inducing |
| One hero moment per page | Carnival of loops |

## Emotional Register

Motion should feel like **Apple** product transitions, **Linear** UI responsiveness, **Stripe** checkout calm, **Framer**-quality easing — **without copying any specific signature**. Khilona Junction adds the **railway metaphor**: tracks draw, arrival fade-up, carriage slide.

## Railway in Motion

| Element | Motion meaning |
|---------|----------------|
| **Track draw** | Progress, section reveal |
| **Arrival fade-up** | Products entering platform |
| **Carriage slide** | Cart drawer, horizontal collections |
| **Signal pulse** | Loading — bounded |
| **Train loading** | Brand indicator — mascot doc |

---

# 2. Motion Principles

| # | Principle | Application |
|---|-----------|-------------|
| 1 | **Purpose over decoration** | Every animation answers "what changed?" |
| 2 | **Fast in, gentle out** | Enter 200–300ms; exit 150–250ms |
| 3 | **GPU-friendly** | `transform` + `opacity` on hot paths |
| 4 | **Respect reduced motion** | System + user preference |
| 5 | **One hero motion per page** | Homepage hero OR section reveal — not both loud |
| 6 | **Skeleton over spinner** | Perceived performance |
| 7 | **No layout animation** | Never animate `width`, `height`, `top`, `left` on hot paths |
| 8 | **Bounded loops** | Loading max 2s cycle; must stop |
| 9 | **Exit faster than enter** | UI feels responsive when leaving |
| 10 | **Railway grammar** | Track/progress metaphor where appropriate — not everywhere |

*Parent: [VISION.md §23](./VISION.md#23-animation-philosophy)*

---

# 3. Duration Scale

> **Token source:** `brandMotion` in `packages/config/tokens/brand-motion.ts` · `duration` in `motion.ts`

| Brand name | Token | ms | Use |
|------------|-------|-----|-----|
| **Swift** | `brandMotion.swift` / `duration.fast` | **150** | Hover, press, toggle, tooltip show |
| **Delight** | `brandMotion.delight` / `duration.normal` | **250** | Menu open, card entrance, drawer, page fade |
| **Gentle** | `brandMotion.gentle` / `duration.slow` | **400** | Section reveal, modal content, hero entrance |
| **Slower** | `duration.slower` | **600** | Full-page transition — rare |
| **Instant** | `duration.instant` | **0** | Reduced motion fallback |

## Duration Selection Guide

| Interaction weight | Duration |
|--------------------|----------|
| Micro (press, icon) | 150ms |
| Standard UI (dropdown, card hover) | 150–250ms |
| Structural (drawer, modal) | 250–400ms |
| Narrative (hero, mascot arrival) | 400ms once |

**Never** exceed 600ms for UI feedback. Users perceive >400ms as slow on mobile.

---

# 4. Easing

> **Token source:** `easing` in `motion.ts` · `brandEasing` in `brand-motion.ts`

| Token | Curve | Use |
|-------|-------|-----|
| `default` / `delight` | `cubic-bezier(0.4, 0, 0.2, 1)` | Standard enter/exit |
| `in` | `cubic-bezier(0.4, 0, 1, 1)` | Elements leaving |
| `out` | `cubic-bezier(0, 0, 0.2, 1)` | Elements entering |
| `spring` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Success micro only — wishlist, cart bump |

**Default:** No bounce. Ease-out on enter, ease-in on exit.

---

# 5. Springs

| Preset | Use | Constraint |
|--------|-----|------------|
| `brandEasing.spring` | Cart bump, wishlist heart tap | Max 1.25 scale |
| Framer spring (stiffness ~300, damping ~30) | Future Lottie handoff | No elastic oscillation >2 cycles |

**Rule:** Springs are **micro-rewards** — not page transitions. Page structure uses easing curves.

---

# 6. Motion Tokens

> **Full architecture:** [03_DESIGN_TOKENS.md §11](./03_DESIGN_TOKENS.md#11-motion-tokens)

| Layer | Location | Contents |
|-------|----------|----------|
| Primitive | `motion.ts` | `duration`, `easing`, `framerPresets` |
| Brand | `brand-motion.ts` | `swift`, `delight`, `gentle` |
| Component | `@repo/ui/motion` | `fadeIn`, `slideUp`, `productCardHover`, etc. |

## Preset → Component Map

| Preset | Export | Consumer |
|--------|--------|----------|
| Fade in | `fadeIn` | Page mount, modals |
| Slide up | `slideUp` / `fadeSlideIn` | Cards, PDP highlights |
| Card hover | `productCardHover` | Product grid |
| Image hover | `productImageHover` | PLP image scale |
| Button press | `buttonPress` | `scale(0.98)` tap |
| Cart bump | `cartBump` | Add to cart feedback |
| Wishlist | `wishlistHeart` | Heart tap |
| Reduced motion | `getMotionProps()` | Conditional disable |

---

# 7. Page Transitions

| Property | Standard |
|----------|----------|
| Enter | Opacity 0→1 + translateY 8px→0 |
| Duration | 250ms (`delight`) |
| Exit | Opacity 1→0, 150ms |
| Between routes | Next.js — soft fade; no slide entire page horizontally |
| Loading | Route-level skeleton — not full-screen train |

**Rule:** Page transitions **never** block interaction >300ms perceived.

---

# 8. Hero Animation

| Property | Standard |
|----------|----------|
| Frequency | **Once per page load** |
| Content | Headline fade-up 400ms OR image parallax **disabled** |
| Mascot | Optional arrival — [07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md) |
| CTA | 50ms stagger after headline |
| Reduced motion | Static hero — no stagger |

*Homepage constraints: [02_BRAND_GUIDELINES.md §29](./02_BRAND_GUIDELINES.md#29-homepage-philosophy) — max 4 visual objects*

---

# 9. Scroll Animation

| Technique | Use | Forbidden |
|-----------|-----|-----------|
| **Intersection fade-up** | Product cards entering viewport | Parallax on product images |
| Stagger | 50ms between card children | 200ms+ stagger chains |
| Track divider draw | Section separator 400ms width | Full-page scroll hijack |
| Lazy reveal | Below-fold sections | Animating above-fold LCP hero |

**Performance:** Use `IntersectionObserver` — not scroll event listeners on every pixel.

---

# 10. Hover Animation

| Element | Motion | Duration |
|---------|--------|----------|
| Product card | `y: -4px` + `shadow-lift` | 250ms |
| Product image | `scale: 1.04` | 300ms (`gentle`) |
| Text links | Color transition only | 150ms |
| Icons | No spin on hover | — |

---

# 11. Button Animation

| State | Motion |
|-------|--------|
| Hover | Optional `scale(1.02)` + shadow — primary only |
| Press | `scale(0.98)` — `buttonPress` |
| Loading | Spinner inside button — width fixed |
| Disabled | No animation |

**Forbidden:** Bouncing buttons, shake on every click, ripple overload.

---

# 12. Card Animation

| Event | Motion |
|-------|--------|
| Mount (grid) | `fadeSlideIn` stagger 50ms |
| Hover | `productCardHover` + `productImageHover` |
| Quick-add reveal | Opacity 0→1, 150ms — bottom of card |
| Wishlist icon | Fade in top-right on hover |

*Micro-interactions: `docs/brand/micro-interactions.md`*

---

# 13. Search Animation

| Phase | Motion |
|-------|--------|
| Expand (mobile) | Width + opacity, 200ms |
| Focus | Ring fade — `ring-joy-500`, 150ms |
| Results appear | Slide down 8px + fade, 250ms |
| Close | Reverse 150ms — faster exit |

---

# 14. Mega Menu Animation

| Property | Standard |
|----------|----------|
| Enter | Fade + translateY -8px→0 |
| Duration | 250ms |
| Exit | 150ms fade |
| Backdrop | Optional mist overlay 150ms |
| Reduced motion | Instant show/hide |

---

# 15. Drawer Animation

| Property | Standard |
|----------|----------|
| Direction | Slide from right (cart, filters) |
| Duration | 250ms enter / 200ms exit |
| Overlay | `surface-ink` at 50% opacity fade |
| Content | Transform translateX only |
| Focus trap | Immediate — no delay for a11y |

**Carriage slide** metaphor — cart is a carriage coupling to your journey.

---

# 16. Modal Animation

| Layer | Motion |
|-------|--------|
| Overlay | Opacity 0→0.5, 200ms |
| Panel | Opacity + scale 0.98→1, 200ms |
| Duration | ≤250ms total perceived |
| Close | Faster exit — 150ms |

**Forbidden:** Bounce-in modal, 600ms+ drama.

---

# 17. Toast Animation

| Property | Standard |
|----------|----------|
| Enter | Slide from top-right + fade, 250ms |
| Stack | Translate existing toasts — 150ms |
| Dismiss | Fade + slide out, 150ms |
| Auto-dismiss | 4000ms — not motion token |
| Reduced motion | Fade only |

---

# 18. Tooltip Animation

| Property | Standard |
|----------|----------|
| Delay show | 300ms — prevent flash |
| Show | Opacity + 4px Y, 150ms |
| Hide | 100ms — instant feel |

---

# 19. Skeleton Loading

| Property | Standard |
|----------|----------|
| Priority | **Preferred** over spinners for content areas |
| Shimmer | Subtle gradient sweep 1.5s — `mist` tones |
| Shape | Match final layout — prevent CLS |
| Duration | Until data — skeleton stops when content mounts |
| Mascot | Only if branded moment warrants — else skeleton |

---

# 20. Progress Indicators

| Type | Motion | Railway metaphor |
|------|--------|------------------|
| Linear bar | Width fill, ease-out | Track fill |
| Stepper (checkout) | Step complete check fade 150ms | Station stops |
| Order tracking | Progress along track line | Journey |
| Upload | Determinate bar | — |
| Indeterminate | **Avoid** — use skeleton instead | — |

**Signal pulse:** Subtle opacity pulse 1.5s on loading dot — max 2 cycles then static.

---

# 21. Empty State Animation

| State | Motion |
|-------|--------|
| Illustration enter | Fade 250ms — static mascot |
| Copy | No typewriter effects |
| CTA | Standard button — no pulse |
| Reduced motion | Static illustration immediately |

Pair with [07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md) poses.

---

# 22. Mascot Animation

> **Full state machine:** [07_MASCOT_GUIDELINES.md §6](./07_MASCOT_GUIDELINES.md#6-animation-states)

| Context | Motion summary |
|---------|----------------|
| Loading | Horizontal walk along track; progress sync |
| Success | Arrival deceleration 400ms → static |
| 404 / empty | Static or single fade-in |
| Frequency | Max 2 mascot moments per session |

**Implementation:** CSS/Lottie future — until then, static PNG + track CSS animation acceptable.

---

# 23. Railway Animation

## Train

| Property | Rule |
|----------|------|
| Axis | Horizontal primary |
| Speed | Constant linear during load loop |
| Smoke | 2–3 wisps, opacity loop 2s max |
| Wheels | Rotate subtle — sync to translate |

## Smoke

Opacity oscillation 0.4–0.7 — never opaque billows.

## Tracks

| Use | Animation |
|-----|-----------|
| Section divider | Width draw left→right 400ms on scroll into view |
| Progress | Fill behind train |
| Color | `neutral-200` or `trust-200` |

## Signals

| State | Visual |
|-------|--------|
| Loading | Amber pulse 1.5s |
| Complete | Forest green — static |
| Error | Ember — static, no blink |

## Platform

Mega-menu and collection headers use **platform sign** typography — fade only, no train pulling in.

---

# 24. Micro Interactions

| Interaction | Motion | Preset | Duration |
|-------------|--------|--------|----------|
| **Wishlist** | Heart scale 1.25 tap | `wishlistHeart` | 150ms |
| **Quick add** | Button fade-in on card hover | CSS opacity | 150ms |
| **Cart** | Icon bump scale 1→1.2→1 | `cartBump` | 250ms spring |
| **Checkout step** | Checkmark draw | SVG stroke | 200ms |
| **Reviews** | Star fill opacity | Per star 50ms stagger | 250ms total |
| **Rating hover** | Star highlight | Color 150ms | — |
| **Filters** | Chip select background | Color 150ms | — |
| **Sorting** | Menu standard | §14 mega menu | 250ms |

**Rule:** Micro-interactions confirm action — never celebrate before success.

---

# 25. Reduced Motion

## System Implementation

`globals.css` applies `@media (prefers-reduced-motion: reduce)`:

- All animations → `0.01ms`
- Transitions → `0.01ms`
- Scroll behaviour → `auto`

## Application Rules

| Original | Reduced fallback |
|----------|------------------|
| Slide drawer | Instant appear |
| Card stagger | All visible immediately |
| Hero entrance | Static |
| Mascot walk | Static illustration |
| Parallax | Disabled |
| Cart bump | Opacity flash only or none |

**Code:** `getMotionProps(reducedMotion)` · `usePrefersReducedMotion()` in `@repo/ui/motion`

---

# 26. Accessibility

| Requirement | Motion response |
|-------------|-----------------|
| `prefers-reduced-motion` | Mandatory support |
| Vestibular disorders | No parallax, no zoom-on-scroll |
| Focus management | Modal/drawer open → focus moved immediately |
| Seizure risk | No flash >3Hz |
| Cognitive load | One animation focus at a time |
| Screen readers | Motion does not replace live region announcements |

*Platform goals: [VISION.md §33](./VISION.md#33-accessibility-philosophy)*

---

# 27. Mobile Performance

| Constraint | Rule |
|------------|------|
| INP target | <200ms — [VISION.md §34](./VISION.md#34-performance-philosophy--budget) |
| Simultaneous animations | Max 3 elements |
| List stagger | Cap 8 items — rest instant |
| LCP | Hero image eager — animate after paint |
| Low-end Android | Prefer CSS over JS-driven layout animation |

---

# 28. GPU Optimization

| ✅ Animate | ❌ Avoid |
|-----------|---------|
| `transform: translate, scale, rotate` | `width`, `height`, `margin` |
| `opacity` | `box-shadow` animation (use transition sparingly) |
| `filter` blur on small overlays only | `filter` on full-screen |
| `will-change: transform` on hover cards — remove after | Permanent `will-change` everywhere |

**Compositor layers:** Promote animated elements only during animation.

---

# 29. Framer Motion Guidelines

| Practice | Standard |
|----------|----------|
| Import presets | From `@repo/ui/motion` — don't fork |
| `initial` / `animate` / `exit` | Consistent with `fadeIn`, `slideUp` |
| `AnimatePresence` | Modals, drawers, toasts only |
| `layout` prop | **Avoid** on product grids — expensive |
| `useReducedMotion` | Wrap or use `getMotionProps` |
| Bundle | Route-level import — motion not in every page chunk if unused |

**Existing usage:** `ProductHighlights.tsx` — `fadeSlideIn` pattern.

---

# 30. CSS Animation Guidelines

| Use CSS when | Use Framer when |
|--------------|-----------------|
| Hover transitions | Exit choreography (`AnimatePresence`) |
| Skeleton shimmer | Staggered lists |
| Reduced motion overrides | Gesture-driven (future) |
| Simple opacity fades | Spring micro-interactions |

| Property | Pattern |
|----------|---------|
| Transition shorthand | `transition: transform 150ms cubic-bezier(0.4, 0, 0.2, 1)` |
| `@keyframes` | Marquee, shimmer only — globals.css |
| `animation` | Bounded loops with iteration count |

---

# 31. When NOT to Animate

| Context | Why |
|---------|-----|
| Checkout payment fields | Stability = trust |
| Error messages | Clarity — instant visible |
| Price changes | No slot-machine number roll |
| Admin tables | Data density |
| Every list item on page load | Overwhelming |
| SEO-critical LCP content | Delay paint |
| Form validation on every keystroke | No shake until submit |

---

# 32. Anti Patterns

| Anti-pattern | Why wrong | Alternative |
|--------------|-----------|-------------|
| Bouncing buttons | Childish | `scale(0.98)` press |
| Confetti on add-to-cart | Carnival | `cartBump` once |
| Parallax product images | Cheap + GPU cost | Static hero |
| Infinite mascot loop | Theme park | 2s max then static |
| 800ms page transition | Sluggish | 250ms fade |
| Animating `height: auto` | Jank | Fixed height or transform |
| Sound effects | Off-brand | Silent |
| Whistle / chug | Cartoon | — |
| Scroll hijacking | Accessibility | Native scroll |
| Rainbow transition gradients | Marketplace | Neutral fade |

*Forbidden list: [VISION.md §23](./VISION.md#23-animation-philosophy)*

---

# 33. Governance

| Change type | Approver |
|-------------|----------|
| New motion preset | Design system lead |
| New duration token | Design system + update 03_DESIGN_TOKENS |
| Hero campaign animation | Brand + design |
| Mascot Lottie | Brand + [07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md) |

## PR Checklist

| # | Question |
|---|----------|
| 1 | Uses token duration/easing? |
| 2 | GPU properties only on hot path? |
| 3 | Reduced motion tested? |
| 4 | One hero motion per page respected? |
| 5 | INP impact acceptable? |
| 6 | Railway metaphor appropriate — not decorative? |
| 7 | Mascot frequency cap respected? |

---

# 34. Versioning

| Version | Scope |
|---------|-------|
| **1.0** | Swift/delight/gentle scale; `@repo/ui/motion` presets; CSS reduced motion |
| **1.1** (future) | Lottie mascot library |
| **2.0** (future) | Shared motion across mobile app — JSON token export |

Breaking changes to duration scale require migration guide and component audit.

---

## Appendix A: Duration Quick Reference

```text
swift   150ms   hover, press, toggle
delight 250ms   drawer, menu, page fade, card enter
gentle  400ms   hero, section reveal, mascot arrival
```

## Appendix B: Signature Motions

| Name | Description |
|------|-------------|
| **Track draw** | Horizontal line width 0→100% |
| **Arrival fade-up** | opacity + translateY(12→0) |
| **Carriage slide** | translateX drawer from right |
| **Signal pulse** | opacity 0.5↔1 on loading indicator |
| **Train loading** | translateX loop on track — bounded |

*Vision reference: [VISION.md §23](./VISION.md#23-animation-philosophy)*

## Appendix C: File Map

| File | Role |
|------|------|
| `packages/config/tokens/motion.ts` | Primitive durations, easing, framerPresets |
| `packages/config/tokens/brand-motion.ts` | swift, delight, gentle |
| `packages/ui/src/motion/index.ts` | React presets |
| `packages/ui/src/globals.css` | Reduced motion media query |

---

*Khilona Junction Motion System v1.0 — extends [02_BRAND_GUIDELINES.md §18](./02_BRAND_GUIDELINES.md#18-motion-language)*
