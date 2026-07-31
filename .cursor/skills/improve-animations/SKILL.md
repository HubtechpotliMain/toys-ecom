---
name: improve-animations
description: >-
  Improve or replace weak animations with calm, purposeful motion for Khilona
  Junction. Use after review-animations or when motion feels noisy or template-like.
---

# Improve Animations

## Defaults

- Duration: short and calm (≈150–400ms) unless storytelling requires longer
- Easing: ease-out / brand `delight` / `spring` sparingly
- Prefer enter/exit fades and subtle translates
- Stagger sparingly (max a few items)

## Patterns

| Intent | Approach |
|--------|----------|
| Reveal section | Fade + slight Y translate once in view (IO) |
| Hover product | Lift shadow / image scale ≤1.03 |
| Chip switch | Crossfade content; no layout jump |
| Page chrome | Instant or near-instant |

## Never

Random gradient pulses, glowing blobs, bounce-everywhere, autoplaying decorative loops that compete with content.
