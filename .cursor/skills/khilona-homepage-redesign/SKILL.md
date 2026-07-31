---
name: khilona-homepage-redesign
description: >-
  Redesign homepage sections while preserving CMS contracts, HomeSectionRenderer
  banner slots, and Core Web Vitals. Use when polishing or rebuilding storefront
  homepage sections.
---

# Khilona Homepage Redesign

## Inventory

`apps/web/app/(shop)/page.tsx` + `HomeSectionRenderer` keys: hero, categories, featured_products, brands, collections, new_arrivals, shop_by_age, choose_your_adventure, best_sellers, trending, why_khilona, testimonials.

## Hard rules

- Preserve CMS/admin configurability
- Preserve banner before/after maps
- Differentiate product rails — never four clones
- Yellow accent only; cream surfaces; editorial layouts
- Keep lazy loading for below-fold sections

## Order

1. Hero (LCP) → 2. Categories / Adventure / Brands → 3. Rails differentiation → 4. Collections / Age / Why / Testimonials → 5. Checklist
