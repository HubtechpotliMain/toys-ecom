---
name: emil-design-eng
description: >-
  Design-engineering craft for Khilona Junction UIs — purposeful interaction,
  calm motion, precise spacing, production-ready components. Use when building
  or refining interactive UI, micro-interactions, or component polish.
---

# Emil-style Design Engineering (Khilona-adapted)

Inspiration only — do not copy any external framework. Always defer to `docs/design/KHILONA_DESIGN_CONSTITUTION.md`.

## Principles

1. **Craft over chrome** — every pixel earns its place
2. **Interaction is design** — hover, focus, press, loading must feel intentional
3. **Motion communicates** — never decorate; prefer transform/opacity
4. **Details compound** — borders, radius, shadow, timing must match one system
5. **Ship production-ready** — a11y, reduced motion, no layout thrash

## Workflow

1. Clarify purpose / emotion / action (constitution)
2. Choose the simplest interaction that works
3. Use existing tokens (`spark`, cream surfaces, radius, shadows)
4. Prefer CSS / Framer Motion over custom scroll JS
5. Verify keyboard + focus rings + `prefers-reduced-motion`

## Storefront vs admin

- Storefront: warm, editorial, railway when it serves the story
- Admin: calm enterprise — no playful motion theater
