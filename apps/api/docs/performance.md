# apps/api — Performance

## Targets

| Metric | Target |
|--------|--------|
| API p95 response | < 300ms |
| DB query p95 | < 50ms |
| Search query | < 100ms |

## Strategies

### Database

- Cursor pagination (never offset on large tables)
- Indexes on hot columns (see `packages/db/docs/indexing.md`)
- Avoid N+1: use joins or batch loading in repositories
- Connection pooling via PgBouncer (production)

### Caching

- Redis for hot data (see [caching.md](caching.md))
- Meilisearch for search (not DB full-text)

### Async Processing

- Email, search indexing, webhooks via BullMQ
- Never block HTTP response for async work

### Response Size

- Paginate all list endpoints (default limit: 20)
- Select only needed columns in queries
- No nested eager loading of full relations

## Monitoring

- Sentry performance traces (planned Phase 7)
- Slow query logging (> 100ms)
- Health check includes DB and Redis latency

## Load Testing

k6 scripts targeting catalog and checkout endpoints before launch (Phase 7). Target: 10K concurrent users.
