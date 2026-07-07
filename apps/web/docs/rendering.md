# apps/web — Rendering

## Strategy by Page Type

| Page | Rendering | Cache |
|------|-----------|-------|
| Homepage | ISR | 60s revalidate |
| PDP | ISR | On-demand revalidation via webhook |
| Category PLP | ISR | 300s revalidate |
| Search results | SSR | No cache (dynamic query) |
| Cart / Checkout | SSR | Private, no cache |
| Account pages | SSR | Private, auth required |
| Policy pages | SSG | Build time |

## Server vs Client Components

**Server Component (default):**
- Product listing data fetch
- PDP product data and JSON-LD
- Category metadata
- Layout shells

**Client Component (`'use client'`):**
- Cart quantity steppers
- Add to cart / wishlist buttons
- Checkout form with payment redirect
- Search autocomplete
- Framer Motion animations

## ISR Revalidation

Product updates trigger revalidation via API webhook:

```
POST /api/revalidate?tag=product-{slug}&secret={REVALIDATE_SECRET}
```

## JSON-LD

Structured data generated in `lib/json-ld.ts`. Extend for Product, BreadcrumbList, Organization schemas per [SEO Strategy](../../../docs/seo/strategy.md).
