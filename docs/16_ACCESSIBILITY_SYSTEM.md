# Khilona Junction — Accessibility System

**Official Inclusive Design & WCAG Compliance Standards**

*Version 1.1*

---

## Document Authority

| Document | Role |
|----------|------|
| **[VISION.md](./VISION.md)** | Accessibility philosophy (§33) — ship requirement |
| **[04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md)** | Readable type, inputs, heading order |
| **[05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md)** | Contrast pairs, focus rings |
| **[08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md)** | Reduced motion, vestibular safety |
| **[09_ILLUSTRATION_SYSTEM.md](./09_ILLUSTRATION_SYSTEM.md)** | Decorative vs informative art |
| **[10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md)** | Alt text, scrims |
| **[11_COMPONENT_LIBRARY.md](./11_COMPONENT_LIBRARY.md)** | Radix primitives, component a11y |
| **[14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md)** | Landmarks, skip links placement |
| **[15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md)** | Touch, reflow, zoom |
| **16_ACCESSIBILITY_SYSTEM.md** (this document) | **Complete accessibility system** |

**Rules:**

1. **Accessibility is mandatory** — not a backlog item. [VISION.md §33](./VISION.md#33-accessibility-philosophy).
2. Contrast values — [05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md). Do not invent color pairs.
3. Motion rules — [08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md).
4. Target **WCAG 2.2 Level AA** minimum; pursue **AAA** where feasible without design compromise.

**Audience:** Entire engineering team, designers, content, QA, AI agents.

---

# Accessibility Philosophy

> Inclusion is premium. An inaccessible product is incomplete.

Khilona Junction serves parents buying at midnight, collectors with motor limitations, users on slow networks with screen readers, and children browsing with grandparents. **Every journey must be completable without a mouse, without sound, and without perfect vision.**

| We commit to | We reject |
|--------------|-----------|
| Perceivable information | Image-only safety or age data |
| Operable interfaces | Keyboard traps |
| Understandable flows | Jargon-only errors |
| Robust markup | Div soup |

---

# Inclusive Design

| Pillar | Khilona Junction application |
|--------|-------------------------------|
| **Recognize exclusion** | Test with assistive tech, not assumptions |
| **Learn from diversity** | Include low-vision, motor, cognitive personas in reviews |
| **Solve for one, extend to many** | Captions, clear labels, large touch — help everyone |
| **Present in different ways** | Text + icon + colour never alone for critical state |

---

# Accessibility Principles

| # | Principle | WCAG alignment |
|---|-----------|----------------|
| 1 | **Perceivable** | Alt text, contrast, captions |
| 2 | **Operable** | Keyboard, no seizure triggers, enough time |
| 3 | **Understandable** | Predictable nav, readable copy, error help |
| 4 | **Robust** | Valid HTML, ARIA only when needed |

---

# Keyboard Navigation

| Requirement | Standard |
|-------------|----------|
| All interactive elements | Focusable via Tab |
| Tab order | Logical DOM order — [Focus Order](#focus-order) |
| Focus visible | 2px ring — [05_COLOR_SYSTEM.md §9](./05_COLOR_SYSTEM.md#9-accessibility) |
| No traps | Except intentional modal focus trap |
| Escape | Closes dialogs, drawers, mega menu |
| Enter / Space | Activates buttons |
| Arrow keys | Menus, tabs, carousels (when focused) |

**Engineering note:** Use native `<button>`, `<a href>`, `<input>` before ARIA widgets.

---

# Focus Management

| Context | Behaviour |
|---------|-----------|
| Page load | Focus on `main` or skip target — not random |
| Route change | Announce title; move focus to `h1` or `main` |
| Modal open | Focus first focusable; trap inside |
| Modal close | Return focus to trigger |
| Drawer open | Focus first item |
| Toast | `role="status"` — does not steal focus |
| Delete confirm | Focus destructive button only after explicit action |

---

# Focus Order

1. Skip link (first)
2. Announcement bar dismiss
3. Header nav
4. Main content — top to bottom, left to right
5. Footer

**Rule:** `tabindex="0"` only for custom widgets. Never `tabindex > 0`.

---

# Skip Links

| Link | Target |
|------|--------|
| "Skip to main content" | `#main` |
| "Skip to search" | `#search` (optional) |

Visually hidden until focused — first focusable element on every page.

*Layout: [14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md)*

---

# Screen Readers

| Requirement | Implementation |
|-------------|----------------|
| Landmarks | `header`, `nav`, `main`, `footer` |
| Headings | One `h1` per page; no skipped levels |
| Live regions | `aria-live="polite"` for cart count, toast |
| Labels | Every input has visible or `aria-label` |
| Decorative images | `alt=""` |
| Icons alone | `aria-hidden` + text or `aria-label` on parent |

### Supported AT (test targets)

| Tool | Platform |
|------|----------|
| NVDA | Windows |
| JAWS | Windows |
| VoiceOver | macOS, iOS |
| TalkBack | Android |

---

# Semantic HTML

| Use | Not |
|-----|-----|
| `<button>` | `<div onClick>` |
| `<a href>` | `<span onClick>` for navigation |
| `<nav>` | Div with class nav |
| `<main>` | Div#main |
| `<label for>` | Placeholder as label |
| `<table>` | Div grid for tabular data |

**Rule:** Correct element first; ARIA second.

---

# ARIA

| Use ARIA when | Avoid ARIA when |
|---------------|-----------------|
| Native element insufficient | Native element exists |
| Live region needed | Static content |
| Custom composite widget | Radix already provides |

### Common patterns

| Pattern | ARIA |
|---------|------|
| Modal | `role="dialog"` `aria-modal="true"` `aria-labelledby` |
| Tabs | `role="tablist"` / `tab` / `tabpanel` |
| Accordion | `aria-expanded` on trigger |
| Loading | `aria-busy="true"` |
| Current nav | `aria-current="page"` |

**Rule:** No ARIA is better than wrong ARIA.

---

# Color Contrast

> **Full token pairs:** [05_COLOR_SYSTEM.md §9](./05_COLOR_SYSTEM.md#9-accessibility)

| Content | WCAG AA | WCAG AAA (target where feasible) |
|---------|---------|----------------------------------|
| Body text | 4.5:1 | 7:1 |
| Large text (18px+ / 14px bold) | 3:1 | 4.5:1 |
| UI components | 3:1 | — |
| Focus indicator | 3:1 vs adjacent | — |

**Never convey state by colour alone** — add icon + text.

---

# Typography Accessibility

> **Full spec:** [04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md)

| Rule | Value |
|------|-------|
| Body minimum | 16px |
| Line height body | 1.5+ |
| Paragraph spacing | Adequate — `space-y-4` |
| Input font size | 16px+ (prevents iOS zoom) |
| Heading order | Sequential h1–h6 |
| All caps | Avoid long strings — harder to read |
| Zoom 200% | Content reflows — no loss |

---

# Forms

| Requirement | Detail |
|-------------|--------|
| Labels | Visible, associated `for` / `id` |
| Required | `aria-required` + visual indicator |
| Instructions | Before input, not placeholder-only |
| Autocomplete | `autocomplete` attributes on checkout |
| Grouping | `fieldset` + `legend` for radios |

### Validation

| State | Pattern |
|-------|---------|
| Error | `aria-invalid="true"` + `aria-describedby` → error id |
| Error message | Specific: "Enter a valid 10-digit mobile number" |
| Success | Don't rely on green alone — optional check icon |
| Timing | Validate on blur; submit on explicit action |

---

# Tables

| Rule | Detail |
|------|--------|
| Admin data | `<th scope="col|row">` |
| Caption | `<caption>` or `aria-label` |
| Sort | Announce sort direction |
| Mobile | Preserve header association in card fallback |

---

# Charts (Admin / Future)

| Rule | Detail |
|------|--------|
| Data table fallback | Provide equivalent table or summary |
| Colour | Distinguishable without colour |
| Motion | Respect reduced motion |

---

# Navigation

| Element | a11y |
|---------|------|
| Header | `<nav aria-label="Primary">` |
| Breadcrumb | `<nav aria-label="Breadcrumb">` + ordered list |
| Mega menu | Arrow keys; Escape closes |
| Mobile drawer | Focus trap; restore on close |
| Current page | `aria-current="page"` |

---

# Dialogs · Drawers · Modals

| Rule | Detail |
|------|--------|
| Focus trap | While open |
| Escape | Closes |
| Background | `aria-hidden` on inert content |
| Title | `aria-labelledby` |
| Scroll lock | Body scroll locked; focus trapped |

Radix primitives — [11_COMPONENT_LIBRARY.md](./11_COMPONENT_LIBRARY.md).

---

# Search

| Rule | Detail |
|------|--------|
| Combobox | `role="combobox"` or command pattern |
| Results | `aria-activedescendant` or roving tabindex |
| No results | Announced: "No products found" |
| Loading | `aria-busy` |

---

# Carousel

| Rule | Detail |
|------|--------|
| Pause | Visible pause control if auto-advance |
| Auto-advance | **Avoid** on homepage — [08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md) |
| Controls | Prev/next labelled |
| Slides | `aria-roledescription="slide"` optional |

---

# Product Cards

| Element | a11y |
|---------|------|
| Card link | Single link wrapping title + image OR explicit "View [name]" |
| Price | In link text or `aria-label` on link |
| Wishlist | Separate button with `aria-label="Add to wishlist"` |
| Badge "New" | In accessible name |

---

# Filters

| Rule | Detail |
|------|--------|
| Applied count | Announced |
| Clear filters | Visible button |
| Checkbox groups | `fieldset` / `legend` |

---

# Checkout

| Rule | Detail |
|------|--------|
| Steps | `aria-current="step"` on progress |
| Errors | Focus first error on submit |
| Payment | Never iframe without label |
| Order summary | Readable by screen reader in logical order |
| Trust | Text alternatives for payment icons |

**No mascot** in checkout — cognitive load — [07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md).

---

# Authentication

| Rule | Detail |
|------|--------|
| Password | Show/hide toggle labelled |
| OTP | Individual inputs or single with label |
| Errors | Generic enough for security; specific enough to fix |
| CAPTCHA | Accessible alternative required if used |

---

# Admin & Seller

| Rule | Detail |
|------|--------|
| Data tables | Full keyboard nav |
| Bulk actions | Confirm with focus management |
| Dense UI | Still 44px touch on tablet |
| Status badges | Text + colour |

---

# Touch Targets

| Requirement | Value |
|-------------|-------|
| Minimum size | **44×44 CSS px** |
| Spacing | 8px between adjacent targets |
| Primary CTA | Full width on mobile acceptable |

*Responsive: [15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md#touch-targets)*

---

# Motor Accessibility

| Need | Solution |
|------|----------|
| Tremor | Large targets, no tiny close buttons |
| One hand | Primary actions bottom zone mobile |
| Voice control | Accessible names match visible labels |
| Switch access | Logical focus order |

---

# Vision Accessibility

| Need | Solution |
|------|----------|
| Low vision | Zoom 200%; reflow |
| Colour blindness | Never colour-only state |
| High contrast mode | Borders visible without colour |
| Screen reader | Semantic structure |

---

# Cognitive Accessibility

| Need | Solution |
|------|----------|
| Clear language | Plain English; avoid railway puns in errors |
| Consistent patterns | Same cart icon everywhere |
| Time limits | None on checkout without warning |
| Distraction | No autoplay video/audio |
| Age guidance | Text + icon — never image-only |

---

# Motion Accessibility

> **Full spec:** [08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md)

| Rule | Detail |
|------|--------|
| `prefers-reduced-motion` | Disable non-essential animation |
| Essential motion | Instant or opacity-only fallback |
| Parallax | Forbidden |
| Flashing | No content flashes > 3/sec |
| Vestibular | No large-scale zoom/spin |

```css
/* Implemented in globals.css — respect user preference */
@media (prefers-reduced-motion: reduce) { ... }
```

---

# Audio & Video

| Rule | Detail |
|------|--------|
| Autoplay | Muted only; never with sound |
| Controls | User must control playback |
| Background audio | Forbidden |

### Captions

| Content | Requirement |
|---------|-------------|
| Product video | Captions when video ships |
| Marketing video | Captions required |

---

# Alt Text

> **Photography rules:** [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md)

| Image type | Alt text |
|------------|----------|
| Product hero | "[Name] — front view" |
| Lifestyle | Describe scene relevant to product |
| Decorative | `alt=""` |
| Icon + text | Icon decorative |
| Icon alone | `aria-label` on control |

**Content team:** Alt text is not marketing copy — describe what's visible.

---

# Illustration Accessibility

> **Full spec:** [09_ILLUSTRATION_SYSTEM.md](./09_ILLUSTRATION_SYSTEM.md)

| Type | Treatment |
|------|-----------|
| Empty state | `alt` describes purpose: "Your wishlist is empty" |
| Decorative mascot | `alt=""` if adjacent text explains |
| Informative diagram | Full description or long description |

---

# Dark Mode Accessibility

| Rule | Detail |
|------|--------|
| Contrast | Re-verify all pairs in dark — [05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md) |
| Images | No reliance on white backgrounds bleeding |
| Focus ring | Visible on dark surfaces |

*v1: Light mode primary; dark mode future — tokens ready.*

---

# Responsive Accessibility

> **Cross-ref:** [15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md)

| Rule | Detail |
|------|--------|
| Reflow | 320px width — no horizontal scroll |
| Zoom | 200% — usable |
| Touch | 44px targets |
| Orientation | Both supported |

---

# Testing Tools

| Tool | Use |
|------|-----|
| **Lighthouse** | CI accessibility score |
| **axe DevTools** | Component + page scans |
| **WAVE** | Quick contrast / structure check |
| **Colour Contrast Analyser** | Token verification |
| **eslint-plugin-jsx-a11y** | Static analysis in CI |

---

# Accessibility CI

Automated accessibility gates connect this documentation to engineering. **Regressions fail the build.**

> **Performance cross-ref:** Lighthouse also gates performance — [14_LAYOUT_SYSTEM.md §Layout Performance](./14_LAYOUT_SYSTEM.md#layout-performance)

## Pipeline

```text
Pull Request / main
        ↓
GitHub Actions
        ↓
┌───────────────────┬────────────────────┬─────────────────────────┐
│ eslint-plugin-    │  axe-core (Playwright│  Lighthouse CI          │
│ jsx-a11y          │  or @axe-core/cli)   │  (accessibility + perf) │
└───────────────────┴────────────────────┴─────────────────────────┘
        ↓
   All pass → merge allowed
   Any fail → block merge
```

## Gate Rules

| Stage | Tool | Threshold | Blocks merge |
|-------|------|-----------|--------------|
| **Lint** | `eslint-plugin-jsx-a11y` | Zero errors | Yes |
| **E2E a11y** | axe-core on critical paths | Zero **serious** + **critical** | Yes |
| **Lighthouse CI** | Accessibility category | Score ≥ **95** | Yes |
| **Lighthouse CI** | CLS (layout) | < **0.1** | Yes — [14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md) |
| **PR comment** | axe violation summary | Informational | No |

## Critical Paths (axe E2E)

| Flow | Pages |
|------|-------|
| Discovery | Homepage, PLP, PDP |
| Conversion | Cart, checkout |
| Account | Login, order history |
| Admin | Product list (smoke) |

## Engineering Ownership

| Task | Owner |
|------|-------|
| CI workflow maintenance | Frontend platform |
| Fixing violations | PR author |
| Baseline updates | Design system + a11y lead approval |
| False positive suppression | Requires ticket + comment in code |

**Rule:** Never disable a11y lint rules globally. Suppressions are per-line with justification.

**AI note:** When generating UI, run `eslint` locally; match patterns in `@repo/ui` Radix primitives.

---

# Assistive Technology Testing

| AT | Platform | Priority |
|----|----------|----------|
| **NVDA** + Chrome | Windows | P0 |
| **VoiceOver** + Safari | iOS, macOS | P0 |
| **TalkBack** + Chrome | Android | P0 |
| **Keyboard only** | All | P0 — every release |

### Keyboard-Only Walkthrough (Required Flows)

1. Homepage → search → PDP → add to cart
2. Checkout guest path
3. Account login → order history
4. Admin: product list → edit

---

# Accessibility Checklist (Release)

| ☐ | Item |
|---|------|
| ☐ | axe / Lighthouse a11y pass |
| ☐ | Keyboard walkthrough complete |
| ☐ | Screen reader spot-check PDP + checkout |
| ☐ | Contrast verified new colours |
| ☐ | Focus visible on all interactives |
| ☐ | Forms: labels + errors associated |
| ☐ | Images: meaningful alt |
| ☐ | Reduced motion respected |
| ☐ | Touch targets 44px mobile |
| ☐ | One h1; heading order valid |
| ☐ | Skip link works |
| ☐ | CI gates pass — [Accessibility CI](#accessibility-ci) |
| ☐ | Defects tagged with severity (P0–P3) |

*Baseline: [VISION.md §33](./VISION.md#33-accessibility-philosophy)*

---

# Accessibility Severity Levels

Standard severity taxonomy for QA, engineering, and product. **Aligns with release governance.**

| Severity | Definition | Examples | Action |
|----------|------------|----------|--------|
| **P0 — Critical** | Blocks core task for assistive tech or keyboard users | Keyboard trap in checkout; missing form labels; body text contrast fail; no focus indicator; image-only age rating | **Block release** |
| **P1 — High** | Major barrier but workaround exists | Wrong heading order; carousel without pause; error not announced; touch target < 44px on primary CTA | **Fix before sprint end** |
| **P2 — Medium** | Degrades experience; does not block purchase | Missing skip link on secondary page; redundant ARIA; non-critical chart without table fallback | **Scheduled** — next sprint |
| **P3 — Low** | Best practice; technical debt | Redundant alt on decorative image; minor landmark nesting | **Backlog** |

### Severity × WCAG

| WCAG impact | Typical severity |
|-------------|------------------|
| Fails Level A criterion on primary flow | P0 |
| Fails Level AA on primary flow | P0 |
| Fails Level AA on secondary/admin | P1 |
| AAA aspiration only | P2–P3 |

### QA Workflow

1. Log defect with severity tag (`a11y-p0`, `a11y-p1`, etc.)
2. P0 → immediate eng escalation; release train stops
3. P1 → fix in current sprint before deploy
4. P2/P3 → triage in weekly a11y review

**Designer note:** P0 issues found in design review must be fixed in Figma before handoff.

**Engineering note:** axe `critical` ≈ P0; `serious` ≈ P1 — map in CI config.

---

# Accessibility QA

| Phase | Activity |
|-------|----------|
| Design | Contrast check in Figma |
| Dev | axe in PR |
| QA | Manual keyboard + VoiceOver |
| Release | Lighthouse gate + CI pipeline — [Accessibility CI](#accessibility-ci) |

**Block release** on P0 a11y defects — see [Accessibility Severity Levels](#accessibility-severity-levels).

---

# Developer Checklist

| ☐ | Use semantic HTML |
| ☐ | Radix / shadcn primitives for complex widgets |
| ☐ | `eslint-plugin-jsx-a11y` clean |
| ☐ | Images: Next `Image` + alt |
| ☐ | Focus styles not removed |
| ☐ | `prefers-reduced-motion` in CSS |
| ☐ | Route change focus management |
| ☐ | No `onClick` on non-interactive elements |

---

# Designer Checklist

| ☐ | Contrast AA on all text |
| ☐ | Focus state designed |
| ☐ | Error states: icon + text + colour |
| ☐ | Touch targets marked 44px |
| ☐ | No colour-only status |
| ☐ | Safety/age info as text |
| ☐ | Motion marked essential vs decorative |

---

# Content Team Checklist

| ☐ | Alt text for all product images |
| ☐ | Link text descriptive ("View LEGO set" not "Click here") |
| ☐ | Headings meaningful |
| ☐ | Plain language errors |
| ☐ | Video scripts include caption source |

---

# Anti-Patterns

| Anti-pattern | Fix |
|--------------|-----|
| `outline: none` without replacement | Custom focus ring |
| Placeholder as label | Persistent label |
| `tabindex="1"` | DOM order |
| Auto-advancing carousel | User control |
| "Click here" links | Descriptive text |
| Age rating image only | Text + icon |
| Div button | `<button>` |
| ARIA on everything | Semantic HTML first |
| Silent form errors | Announce + focus |
| Disabled submit with no explanation | Helper text |

---

# Future Improvements

| Initiative | WCAG / UX benefit |
|------------|-------------------|
| WCAG 2.2 AAA body text | 7:1 contrast everywhere |
| Sign language video | PDP demos |
| Reading level indicators | Gift guides |
| Dyslexia-friendly mode | Optional OpenDyslexic — evaluate |
| Expanded axe E2E coverage | Seller dashboard, wishlist |
| User testing with disabled users | Quarterly |

---

# Governance

| Role | Responsibility |
|------|----------------|
| **Accessibility lead** | Standards, audits, training |
| **Design system** | Token contrast, focus specs |
| **Engineering** | Implementation, axe CI |
| **QA** | Release checklist |
| **Legal / compliance** | ADA / RPwD Act alignment (India) |

**Escalation:** P0 a11y bugs = release blocker — [Severity Levels](#accessibility-severity-levels).

---

# Versioning

| Version | Scope |
|---------|-------|
| 1.0 | WCAG 2.2 AA target; storefront + admin |
| 1.1 | Severity levels; CI pipeline specification |
| Minor | New component a11y spec |
| Major | WCAG level change |

---

## WCAG 2.2 Mapping (Key Criteria)

| Criterion | Khilona Junction control |
|-----------|-------------------------|
| 1.1.1 Non-text Content | Alt text system |
| 1.4.3 Contrast (Minimum) | Color tokens |
| 1.4.11 Non-text Contrast | UI components |
| 2.1.1 Keyboard | Full keyboard nav |
| 2.4.7 Focus Visible | Focus ring tokens |
| 2.5.8 Target Size (Minimum) | 44px touch |
| 3.3.1 Error Identification | Form validation |
| 3.3.2 Labels or Instructions | Label system |
| 4.1.2 Name, Role, Value | Semantic HTML + ARIA |

---

*Khilona Junction Accessibility System v1.1 · Inclusion is premium.*
