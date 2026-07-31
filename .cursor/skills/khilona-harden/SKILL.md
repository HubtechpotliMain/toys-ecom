---
name: khilona-harden
description: >-
  Impeccable /harden — production-readiness pass for Khilona UI: a11y, reduced
  motion, image sizes, hydration safety, CMS safety, dual-system boundary.
  Use before shipping a page as complete.
---

# Impeccable Harden (/harden)

## Harden checklist

- [ ] Keyboard + visible focus
- [ ] WCAG AA contrast on text/CTAs
- [ ] `prefers-reduced-motion` honored
- [ ] `next/image` with sensible `sizes`; no CLS
- [ ] No hydration mismatches (deterministic render)
- [ ] Marketing content still CMS-configurable
- [ ] Admin not polluted with storefront chrome (and vice versa)
- [ ] No secrets or hardcoded env in client
- [ ] Dynamic imports / LazySection for below-fold where appropriate
- [ ] Constitution quality checklist all yes

## Output

Pass / Blocked — list blockers only.
