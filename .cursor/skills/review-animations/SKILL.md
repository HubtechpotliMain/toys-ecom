---
name: review-animations
description: >-
  Review animations and transitions on Khilona pages for purpose, performance,
  and calm premium feel. Use when auditing motion, Framer Motion usage, or
  scroll effects.
---

# Review Animations

## Ask for every animation

1. What does it communicate?
2. Would removing it hurt understanding?
3. Is it GPU-safe (transform/opacity only)?
4. Does it respect `prefers-reduced-motion`?
5. Does it risk CLS or delayed LCP?

## Red flags

- Scroll listeners without IO / Motion `useScroll`
- Layout properties animated (top/left/height/width)
- Infinite loops on marketing content without pause control
- Motion on every card in a grid
- Admin screens with storefront-level spectacle

## Output

List each animation: **Keep** / **Simplify** / **Remove** + one-line reason.
