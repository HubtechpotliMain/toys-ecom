# apps/web — Customer Storefront

**App:** Customer-facing ecommerce storefront for Khilona Junction  
**Tech:** Next.js 15 App Router, React 19, Tailwind CSS  
**Port:** 3000 (development)  
**Deploy:** Vercel

---

## Purpose

Public storefront where customers discover, evaluate, and purchase toys. Optimized for SEO, mobile-first UX, and Core Web Vitals.

---

## Responsibilities

- Product discovery (homepage, categories, collections, brands, search)
- Product detail pages with reviews and recommendations
- Cart and checkout flow (Cashfree payments)
- Customer authentication and account management
- SEO rendering (ISR, JSON-LD, meta tags)
- Performance (LCP < 2s, Lighthouse 95+)

---

## Public APIs

Consumes REST API at `apps/api` (`/v1/*`). No public API exposed.

---

## Internal Flow

```
Browser → Next.js (Vercel) → API (Railway) → PostgreSQL/Redis/Meilisearch
                ↓
         Cloudflare CDN (images from R2)
```

---

## Dependencies

| Package | Usage |
|---------|-------|
| `packages/ui` | Shared components |
| `packages/types` | Zod schemas, API types |
| `packages/utils` | Currency, GST, slug formatting |
| `packages/config` | Tailwind, ESLint, TypeScript configs |

---

## Route Groups

| Group | Path prefix | Purpose |
|-------|-------------|---------|
| `(shop)` | `/`, `/products`, `/categories` | Catalog browsing |
| `(auth)` | `/login`, `/register` | Authentication |
| `(account)` | `/account/*` | Customer account |
| `(checkout)` | `/cart`, `/checkout` | Purchase flow |
| `(content)` | `/shipping-policy`, etc. | Static content |

See [routing.md](routing.md).

---

## Performance Considerations

- Server Components default; Client Components only for interactivity
- ISR for PDP and PLP pages
- `next/image` with Cloudflare CDN URLs
- Route-level `loading.tsx` skeletons
- Cart state in Zustand with API sync

---

## Security Considerations

- JWT in httpOnly cookie; no tokens in localStorage
- No secrets in client bundle
- CSP headers via Next.js config
- Checkout data validated server-side

---

## Best Practices

- Fetch catalog data in Server Components
- Use React Query for client-side mutations (cart, wishlist)
- Colocate components with their route group
- Follow [Design Language](../../../docs/design/design-language.md)

---

## Future Improvements

- PWA support
- One-click checkout for returning users
- AI search UI (Phase 4)
- Regional language support

---

## Known Limitations

- Brand displays as "Toy E-com" in code (rebrand in Phase 7)
- Some pages depend on partial API implementation
- E2E coverage minimal (one Playwright spec)

---

## Testing Strategy

- Playwright E2E in `e2e/storefront.spec.ts`
- Expand to full checkout flow in Phase 2
- Lighthouse CI on PR (planned)

---

## Related Docs

- [architecture.md](architecture.md)
- [routing.md](routing.md)
- [rendering.md](rendering.md)
- [performance.md](performance.md)
- [accessibility.md](accessibility.md)
- [Product Vision](../../../docs/product/vision.md)
