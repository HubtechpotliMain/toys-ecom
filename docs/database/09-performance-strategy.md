# Document 9 — Performance Strategy

**Khilona Junction Enterprise Database Architecture**  
**Version:** 1.0 · **Phase:** 2

---

## Performance Targets

| Query Type | Target | Measurement |
|------------|--------|-------------|
| Common lookups (PK, slug) | < 5ms | EXPLAIN ANALYZE |
| Catalog list (PLP) | < 100ms | API p95 |
| Product page (DB portion) | < 200ms | API p95 |
| Cart operations | < 50ms | API p95 |
| Checkout create order | < 300ms | Transaction total |
| Admin table list | < 150ms | API p95 |
| Search (Meilisearch) | < 100ms | Not PostgreSQL |
| Cache hit (Redis) | < 50ms | Redis latency |
| Analytics aggregate | < 500ms | Pre-computed snapshots |

**Concurrent users:** 10,000 with connection pooling and read optimization.

---

## Query Optimization

| Technique | Application |
|-----------|-------------|
| EXPLAIN ANALYZE | All queries > 100ms in development |
| Avoid SELECT * | Explicit columns in Drizzle queries |
| JOIN over N+1 | Eager load product + images + variants in one query |
| LIMIT always | Pagination on all lists |
| Prepared statements | Drizzle/postgres.js default |
| Batch inserts | Bulk import, analytics flush |

### Hot Path: PDP

```sql
-- Single round-trip pattern (simplified)
SELECT p.*, json_agg(v.*) variants, json_agg(i.*) images
FROM products p
LEFT JOIN product_variants v ON ...
LEFT JOIN product_images i ON ...
WHERE p.slug = $1 AND p.deleted_at IS NULL
GROUP BY p.id;
```

Prefer application-layer parallel queries if JOIN aggregation complex.

---

## Index Optimization

See [05-index-strategy.md](05-index-strategy.md). Review quarterly with `pg_stat_user_indexes`.

---

## Connection Pooling

| Environment | Tool | Pool Size |
|-------------|------|-----------|
| Development | postgres.js direct | 5 |
| Production API | PgBouncer (transaction mode) | 20-50 per API instance |
| Migrations | Direct connection | 1 |
| Analytics jobs | Separate pool | 5 |

**Rule:** `pool_size × api_instances < PostgreSQL max_connections × 0.7`

Railway PostgreSQL: monitor connection count. Scale pool before adding API replicas.

---

## Partitioning Strategy

### Phase 1 (Launch — < 1M orders)

No partitioning. Indexes sufficient.

### Phase 2 (1M+ orders)

```sql
-- orders partitioned by month
CREATE TABLE orders (
  ...
) PARTITION BY RANGE (created_at);

CREATE TABLE orders_2026_01 PARTITION OF orders
  FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
```

| Table | Partition Key | When |
|-------|---------------|------|
| orders | created_at (monthly) | > 1M rows |
| order_items | order created_at | With orders |
| event_tracking | occurred_at (monthly) | > 10M rows |
| audit_logs | created_at (yearly) | > 5M rows |
| ai_search_logs | created_at (monthly) | > 1M rows |

### Partition Maintenance

- Auto-create partitions 3 months ahead (scheduled job)
- Detach old partitions to archive storage
- Queries must include partition key in WHERE for pruning

---

## Materialized Views

| View | Refresh | Purpose |
|------|---------|---------|
| mv_product_stats | Hourly | review_count, average_rating, units_sold |
| mv_category_product_counts | Hourly | Product count per category |
| mv_daily_revenue | Nightly | Admin dashboard |
| mv_low_stock_products | Every 15 min | Admin alerts |

```sql
REFRESH MATERIALIZED VIEW CONCURRENTLY mv_product_stats;
```

**Trade-off:** Stale data up to refresh interval. Acceptable for admin dashboards.

---

## Read Optimization

| Strategy | Detail |
|----------|--------|
| Read replica | Railway read replica for catalog GET endpoints (Phase 2 scale) |
| Redis cache | Category tree, settings, featured products |
| CDN | Media URLs — no DB for images |
| Meilisearch | Product search — PostgreSQL fallback only |
| dashboard_snapshots | Pre-computed admin metrics |

### Read/Write Split

```
Writes → Primary PostgreSQL
Catalog reads → Replica (eventual consistency < 1s)
Orders/Checkout → Primary always
```

---

## Write Optimization

| Strategy | Detail |
|----------|--------|
| Batch analytics | Buffer events in Redis; flush every 5s |
| Async denorm | Update average_rating via BullMQ, not sync trigger |
| Debounce view_count | Increment in Redis; flush to PG every minute |
| Bulk stock update | Single transaction for purchase entry |

---

## Pagination Strategy

### Cursor Pagination (Default)

```sql
SELECT * FROM products
WHERE deleted_at IS NULL
  AND created_at < :cursor
ORDER BY created_at DESC
LIMIT 20;
```

| Advantage | Offset pagination |
|-----------|-------------------|
| Consistent with inserts | OFFSET 10000 scans rows — O(n) |
| No skipped/duplicate pages | Required for infinite scroll |

### Offset Allowed

Admin exports, internal tools with small datasets (< 1000 rows).

---

## Caching Layers

```mermaid
flowchart TB
    Client[Client]
    CDN[Cloudflare CDN]
    API[NestJS API]
    Redis[Redis Cache]
    PG[(PostgreSQL)]
    Meili[Meilisearch]

    Client --> CDN
    Client --> API
    API --> Redis
    Redis -->|miss| PG
    API --> Meili
    CDN -->|images| R2[R2]
```

| Cache Key | TTL | Invalidation |
|-----------|-----|--------------|
| `catalog:categories` | 5 min | Category mutation |
| `product:{slug}` | 1 min | Product update webhook |
| `settings:public` | 5 min | Settings update |
| `cart:{id}` | 30 days | Cart mutation |

---

## Redis Strategy

Redis is **not** source of truth. Cache miss rebuilds from PostgreSQL.

| Use | Not Use |
|-----|---------|
| Session, cart cache | Permanent order storage |
| Rate limiting counters | Inventory authority (use PG row lock) |
| BullMQ queues | Search index (use Meilisearch) |

---

## Background Processing

| Job | Queue | DB Impact |
|-----|-------|-----------|
| Search index | search | Read product, write Meilisearch |
| Denorm ratings | default | Batch UPDATE products |
| Analytics flush | analytics | Batch INSERT event_tracking |
| Partition create | maintenance | DDL monthly |
| Archive orders | maintenance | MOVE to partition |
| AI generation | ai | INSERT ai_* tables |

---

## Monitoring

| Metric | Alert Threshold |
|--------|-----------------|
| Query p95 | > 500ms |
| Connection pool wait | > 100ms |
| Replication lag | > 5s |
| Dead tuples | > 20% (vacuum) |
| Disk usage | > 80% |

Tools: Railway metrics, Sentry performance, `pg_stat_statements`.

---

## Load Testing Targets

Before launch (Phase 7):

| Scenario | Target |
|----------|--------|
| 10K concurrent catalog browse | p95 < 300ms |
| 500 checkout/minute | No inventory oversell |
| Connection pool | No exhaustion |

Tool: k6 with read-heavy + checkout write mix.

---

## Related Documents

- [05 — Index Strategy](05-index-strategy.md)
- [Technical Architecture](../architecture/technical-architecture.md)
- [packages/db/docs/optimization.md](../../packages/db/docs/optimization.md)
