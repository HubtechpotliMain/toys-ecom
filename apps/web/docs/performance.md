# apps/web — Performance

## Targets

| Metric | Target |
|--------|--------|
| Lighthouse Performance | 95+ |
| LCP | < 2s |
| INP | < 200ms |
| CLS | < 0.05 |
| TTFB | < 200ms |
| Homepage load | < 1s |
| PDP load | < 700ms |

## Strategies

### Images

- `next/image` with explicit `width`, `height`, `sizes`
- WebP format from R2/CDN
- Blur placeholder (blurhash planned)
- LCP image: `priority` prop, preload

### JavaScript

- Server Components reduce client bundle
- Dynamic `import()` for heavy components (checkout, animations)
- Target: homepage bundle < 150KB gzipped

### Fonts

- `next/font` with `display: swap`
- Subset Latin characters only initially

### Caching

- ISR for catalog pages
- `Cache-Control` headers on static assets
- React Query `staleTime` for client fetches

### Monitoring

- Lighthouse CI on PR (planned Phase 7)
- Vercel Analytics for Web Vitals
- Sentry performance monitoring (planned)

See [Technical Architecture](../../../docs/architecture/technical-architecture.md).
