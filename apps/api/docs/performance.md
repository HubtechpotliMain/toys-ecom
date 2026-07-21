# apps/api — Performance (Document 017)

## Targets

| Metric | Target |
|--------|--------|
| API p95 | < 200ms |
| Search p95 | < 100ms |
| Homepage LCP | < 2s |
| Concurrent users | 10,000 |

## Background processing (17.4)

| Domain | Queue | Never blocks HTTP |
|--------|-------|-------------------|
| Email | `email` | ✅ |
| AI | `ai` | ✅ |
| Search indexing | `search-sync` | ✅ |
| SEO sitemap | `seo` | ✅ |
| Analytics | `analytics` | ✅ |

## Observability (17.5)

- `X-Request-Id` on every response
- Structured JSON logs + recent buffer
- Lightweight request traces
- Error ring buffer (admin Observability page)
- Extended health: DB, Redis, queues, cache

## Load testing (17.6)

See [load-testing.md](load-testing.md).

Admin: `/performance/benchmark`, `/performance/capacity`
