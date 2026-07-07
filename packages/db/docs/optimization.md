# packages/db — Optimization

## Query Patterns

- Use Drizzle `select()` with explicit columns (avoid `SELECT *`)
- Join related tables in single query (avoid N+1)
- Cursor pagination with `WHERE id > :cursor ORDER BY id LIMIT :n`

## Connection Pooling

Development: direct connection via `postgres.js`.

Production: PgBouncer on Railway for connection pooling.

## Caching Layer

API caches hot queries in Redis (category tree, settings). Database is source of truth.

## Scaling Path

1. Index audit (Phase 7)
2. Read replicas for catalog queries
3. Materialized views for analytics dashboards
4. Table partitioning for `orders` at > 10M rows

## Monitoring

- Log queries > 100ms
- Railway PostgreSQL metrics dashboard
- Sentry performance for slow API endpoints
