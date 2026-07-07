# apps/admin — Performance

## Targets

Admin is internal; lower bar than storefront but must remain responsive.

| Metric | Target |
|--------|--------|
| Dashboard load | < 2s |
| Table page load | < 1.5s |
| Form submit feedback | < 500ms perceived |

## Strategies

- Server-side pagination (never load full dataset)
- TanStack Table with virtual scrolling for 1000+ rows
- React Query `keepPreviousData` for smooth pagination
- Debounce search inputs (300ms)
- Optimistic updates for status toggles (order status, review approve)
- Image uploads direct to R2 (no API proxy for file bytes)

## Anti-Patterns

- Loading all products client-side
- Full page reload after form submit
- Blocking UI during background operations
