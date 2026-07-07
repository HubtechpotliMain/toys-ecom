# apps/api — REST API

**App:** NestJS REST API for Khilona Junction  
**Tech:** NestJS 10, Drizzle ORM, BullMQ, passport-jwt  
**Port:** 3001 (development), prefix `/v1`  
**Deploy:** Railway (Docker)

---

## Purpose

Central business logic layer. All data access, external integrations, and background jobs.

---

## Responsibilities

- Customer and admin authentication (JWT)
- RBAC authorization
- Catalog, commerce, and inventory management
- Payment processing (Cashfree) and shipping (Shiprocket)
- Media presigned uploads (Cloudflare R2)
- Search indexing (Meilisearch via BullMQ)
- Email notifications (Resend)
- SEO metadata management
- Audit logging
- Webhook handling
- Swagger API documentation

---

## Public APIs

- REST: `http://localhost:3001/v1` (dev)
- Swagger: `http://localhost:3001/v1/docs`
- Health: `GET /v1/health`

---

## Internal Flow

```
HTTP Request → Guards → Controller → Service → Repository → PostgreSQL
                                    ↓
                              BullMQ → Redis → Workers
                                    ↓
                              External APIs (Cashfree, Shiprocket, R2, Resend, OpenAI)
```

---

## Dependencies

| Package | Usage |
|---------|-------|
| `packages/db` | Drizzle client and schema |
| `packages/types` | Shared types |
| `packages/utils` | GST, currency, slug, crypto |

---

## Modules

26 feature modules. See [modules.md](modules.md).

---

## Performance Considerations

- Redis caching for hot paths (settings, category tree)
- Cursor pagination on all list endpoints
- DB connection pooling (PgBouncer in production)
- BullMQ for async work (never block HTTP for email/search)
- Response compression

---

## Security Considerations

- Helmet.js security headers
- Global rate limiting (100 req/min)
- JWT validation on protected routes
- class-validator on all DTOs
- Audit log for admin mutations
- Webhook signature verification (Cashfree, Shiprocket)

---

## Best Practices

- Controller → Service → Repository pattern
- No business logic in controllers
- Throw NestJS HTTP exceptions with consistent error shape
- Document all endpoints in Swagger

---

## Future Improvements

- AI Gateway module (Phase 4)
- Per-route rate limiting
- GraphQL evaluation (not planned — REST sufficient)
- Read replica routing for catalog queries

---

## Known Limitations

- Admin route prefixes inconsistent (Phase 1 fix)
- In-memory Redis fallback in dev (not for production)
- Minimal integration test coverage
- Sentry not wired despite env vars

---

## Testing Strategy

- Vitest unit tests for services
- Integration tests per module (planned Phase 7)
- Health check test exists

---

## Related Docs

- [architecture.md](architecture.md)
- [authentication.md](authentication.md)
- [modules.md](modules.md)
- [caching.md](caching.md)
- [security.md](security.md)
- [performance.md](performance.md)
