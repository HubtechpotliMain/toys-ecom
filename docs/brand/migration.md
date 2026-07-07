# Migration Guide

## Token mapping

| Old | New |
|-----|-----|
| `bg-primary` | `bg-joy-700` |
| `text-primary` | `text-joy-700` or `text-trust-600` for links |
| `bg-background` | `bg-surface-cloud` |
| `bg-card` | `bg-surface-snow` |
| `shadow-sm` | `shadow-soft` |
| `shadow-md` (hover) | `shadow-lift` |
| `rounded-lg` (cards) | `rounded-friendly` |

## App checklist

### apps/web
- [x] Brand tokens wired globally
- [x] Header/Footer use trust/joy
- [x] ProductCard → `@repo/ui/patterns/product-card`
- [ ] CartDrawer → Sheet + motion

### apps/admin
- [x] Sidebar active `bg-joy-700`
- [ ] Reports charts brand colors

## Lint

```bash
pnpm --filter @repo/config check-design-tokens
```
