# apps/web — Routing

## App Router Structure

```
app/
├── layout.tsx                 # Root layout (fonts, providers)
├── (shop)/
│   ├── page.tsx               # Homepage
│   ├── products/[slug]/page.tsx
│   ├── categories/page.tsx
│   ├── categories/[slug]/page.tsx
│   ├── brands/page.tsx
│   └── collections/[slug]/page.tsx  # planned
├── (auth)/
│   ├── login/page.tsx
│   └── register/page.tsx
├── (account)/
│   ├── layout.tsx             # Account sidebar layout
│   ├── account/page.tsx
│   ├── account/orders/page.tsx
│   ├── account/orders/[id]/page.tsx
│   ├── account/wishlist/page.tsx
│   └── account/profile/page.tsx
├── (checkout)/
│   ├── cart/page.tsx
│   └── checkout/page.tsx
└── (content)/
    ├── shipping-policy/page.tsx
    └── ...
```

## Route Conventions

- Route groups `(name)` do not affect URL
- Dynamic segments: `[slug]`, `[id]`
- `layout.tsx` per group for shared chrome
- `loading.tsx` for Suspense fallbacks
- `error.tsx` for error boundaries

## Planned Routes (from Product Vision)

| Route | Phase |
|-------|-------|
| `/shop-by-age/{range}` | 5 |
| `/occasions/{slug}` | 5 |
| `/collections/{slug}` | 2 |
| `/blog/{slug}` | 3 |
| `/search` | 2 |

## SEO Routes

- `sitemap.xml` — dynamic generation (Phase 5)
- `robots.txt` — static config

See [SEO Strategy](../../../docs/seo/strategy.md).
