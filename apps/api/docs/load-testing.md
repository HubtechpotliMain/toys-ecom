# Phase 17.6 — Load Testing & Scalability

## Targets

| Metric | Budget |
|--------|--------|
| Concurrent users | 10,000 |
| Search p95 | < 100ms |
| API p95 | < 200ms |
| Homepage LCP | < 2s |
| Background jobs | Never block HTTP |

## CLI stress runner

```bash
# From apps/api
node scripts/load-test/run.mjs --scenario health_burst --concurrency 50 --iterations 200
node scripts/load-test/run.mjs --scenario search_burst --concurrency 40 --iterations 100
node scripts/load-test/run.mjs --scenario catalog_burst --concurrency 30 --iterations 150
node scripts/load-test/run.mjs --scenario mixed_burst --concurrency 50 --iterations 200
```

Exit code `2` = regression (outside budget).

## Admin UI

Performance → Benchmarks & Load → Stress test buttons  
Performance → Capacity Planning → replica recommendations

## Horizontal scaling checklist

1. Stateless API replicas behind load balancer
2. Redis required (no in-memory fallback in production)
3. BullMQ workers scale independently (AI, SEARCH_SYNC, SEO, ANALYTICS, EMAIL)
4. Meilisearch replicas for search < 100ms
5. Postgres read replicas for catalog listing if needed

## Regression gates (CI)

- Unit: `npm run test -- test/performance-*.spec.ts`
- Load script against staging before release
