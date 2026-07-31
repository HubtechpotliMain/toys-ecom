---
name: khilona-optimize
description: >-
  Optimize Khilona storefront for Core Web Vitals — LCP, CLS, lazy load, RSC
  boundaries, next/image, dynamic imports. Use with /optimize or performance work.
---

# Khilona Optimize (/optimize)

Targets: Lighthouse 95+ · LCP &lt; 2.5s · CLS &lt; 0.1

## Checklist

- Server Components by default; client only when needed
- `next/image` with sizes; preload only LCP hero assets
- `dynamic()` + `LazySection` below the fold
- No layout-shifting fonts/images; reserve space
- No JS scroll listeners — IntersectionObserver / CSS / Motion useScroll
- GPU transforms only; avoid animating layout properties
- Trim unused client bundles on homepage rails
