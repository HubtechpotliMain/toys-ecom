# apps/api — Caching

## Redis Usage

| Key Pattern | TTL | Content |
|-------------|-----|---------|
| `session:{id}` | 7 days | User session data |
| `cart:{sessionId}` | 30 days | Guest cart items |
| `catalog:categories` | 5 min | Category tree |
| `settings:public` | 5 min | Public store settings |
| `product:{slug}` | 1 min | Hot product cache |

## Cache Strategy

- **Cache-aside:** Check Redis → miss → query DB → set Redis
- **Invalidation:** Delete keys on mutation (product update → invalidate product + category caches)
- **BullMQ:** Queue jobs use Redis as backing store

## Development Fallback

`in-memory-store.ts` provides fallback when Redis unavailable. **Not for production.**

## Production Requirements

- Redis required in staging and production (Phase 7)
- No in-memory fallback in production — fail loudly if Redis down
- Connection pooling via ioredis

## Response Caching

- Public catalog endpoints: `Cache-Control: public, max-age=60`
- User-specific endpoints: `Cache-Control: private, no-cache`
- Admin endpoints: never cached

## Future

- CDN caching for public API responses at edge (evaluate at scale)
- Cache warming on deploy for category tree and featured products
