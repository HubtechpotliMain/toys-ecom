# Khilona Junction — Technical Architecture

**Document:** Technical Architecture (Deliverable 3)  
**Version:** 1.0  
**Last updated:** July 6, 2026

Comprehensive system design with decision rationale, alternatives, trade-offs, and scaling path.

> Quick reference: [Architecture Overview](overview.md)

---

## Architecture Summary

Khilona Junction uses a **modular monolith** pattern: Next.js frontends (customer + admin) communicate with a single NestJS API backed by PostgreSQL, Redis, Meilisearch, and Cloudflare R2.

```mermaid
flowchart TB
    subgraph clients [Clients]
        Web[apps/web\nVercel]
        Admin[apps/admin\nVercel]
    end

    subgraph edge [Edge]
        CDN[Cloudflare CDN]
        WAF[Cloudflare WAF]
    end

    subgraph api_layer [API Layer]
        API[apps/api\nNestJS on Railway]
    end

    subgraph data [Data Layer]
        PG[(PostgreSQL 16)]
        Redis[(Redis 7)]
        Meili[(Meilisearch)]
        R2[(Cloudflare R2)]
    end

    subgraph external [External Services]
        Cashfree[Cashfree Payments]
        Shiprocket[Shiprocket Shipping]
        Resend[Resend Email]
        OpenAI[OpenAI via AI Gateway]
    end

    Web --> CDN --> API
    Admin --> CDN --> API
    CDN --> R2
    API --> PG
    API --> Redis
    API --> Meili
    API --> R2
    API --> Cashfree
    API --> Shiprocket
    API --> Resend
    API --> OpenAI
```

---

## Frontend

### Decision: Next.js 15 App Router on Vercel

| Alternative | Why Not (for now) |
|-------------|-------------------|
| Remix | Smaller ecosystem for admin dashboards; team familiarity with Next |
| SPA (Vite + React) | Poor SEO for product pages; SSR required |
| Separate mobile native | Phase 3+; web-first with PWA bridge |

### Customer Web (`apps/web`)

| Concern | Approach |
|---------|----------|
| Rendering | Server Components default; Client Components for interactivity |
| Data fetching | Server-side fetch for SEO pages; React Query for client state |
| Caching | ISR for PDP/PLP (revalidate on product update webhook) |
| Cart state | Zustand + API sync |
| Auth | JWT in httpOnly cookie; refresh token rotation |
| Images | `next/image` + Cloudflare CDN URLs from R2 |

### Admin Panel (`apps/admin`)

| Concern | Approach |
|---------|----------|
| Auth | Separate admin JWT (`JWT_ADMIN_SECRET`) |
| Data tables | TanStack Table + server-side pagination |
| Forms | react-hook-form + Zod; shared schemas from `packages/types` |
| Media upload | Presign → direct PUT to R2 → save URL via API |

### Trade-offs

- **Monorepo frontends** share `packages/ui` but deploy independently — good isolation, requires coordinated design token updates
- **Vercel** optimizes Next.js but ties hosting; acceptable for speed-to-market

---

## Backend

### Decision: NestJS Modular Monolith on Railway

| Alternative | Why Not (for now) |
|-------------|-------------------|
| Microservices | Premature; 10K concurrent users manageable on monolith |
| Serverless functions | Cold starts hurt checkout latency; complex transaction boundaries |
| tRPC only | Admin and future mobile need REST/OpenAPI contract |

### Module Structure

26 feature modules, each with controller → service → repository:

`auth`, `admin-auth`, `rbac`, `users`, `catalog`, `inventory`, `cart`, `wishlist`, `pricing`, `orders`, `payments`, `shipping`, `media`, `search`, `reviews`, `cms`, `notifications`, `support`, `seo`, `analytics`, `audit`, `settings`, `webhooks`, `health`

### API Conventions

| Rule | Value |
|------|-------|
| Base path | `/v1` |
| Auth header | `Authorization: Bearer <token>` |
| Response envelope | `{ success, data, meta?, error? }` |
| Pagination | Cursor-based (`cursor`, `limit`) |
| Documentation | Swagger at `/v1/docs` |
| Rate limit | 100 req/min global; tighter on auth endpoints |

### Extraction Path (Future)

When traffic exceeds monolith comfort (~50K concurrent):

1. Extract search service (Meilisearch + AI layer)
2. Extract notification service (email/SMS/push)
3. Keep commerce transactions in core API

---

## Database

### Decision: PostgreSQL 16 + Drizzle ORM

| Alternative | Why Not |
|-------------|---------|
| MongoDB | Relational commerce data (orders, inventory) fits SQL |
| Prisma | Drizzle offers lighter runtime, SQL-close control |
| MySQL | PostgreSQL JSON, full-text, and ecosystem preferred |

### Schema

69 tables across 10 domains in `packages/db`. See [database/schema.md](../database/schema.md).

### Indexing Strategy

| Hot path | Index |
|----------|-------|
| Product by slug | Unique index on `products.slug` |
| Order by user | `(user_id, created_at DESC)` |
| Inventory by SKU | Unique on `product_variants.sku` |
| Search sync | `products.updated_at` for delta indexing |

### Scaling Path

1. Connection pooling (PgBouncer on Railway)
2. Read replicas for catalog/search reads
3. Partition orders table by year if > 10M rows

---

## Authentication

### Customer Auth

| Token | TTL | Storage |
|-------|-----|---------|
| Access JWT | 15 min | httpOnly cookie or Authorization header |
| Refresh token | 7 days | Hashed in DB; rotated on use |

Flows: email/password, OTP, email verify, password reset.

### Admin Auth

| Token | TTL | Storage |
|-------|-----|---------|
| Admin JWT | 8 hours | Cookie + localStorage (`admin_token`) |
| Session | Tracked | `admin_sessions` table |

### RBAC

Roles and permissions in database; `@Permissions()` decorator on admin routes. Permission seed must align with controller decorators.

### Rate Limiting

- Global: 100 req/min (`@nestjs/throttler`)
- Auth endpoints: 10 req/min per IP (planned tightening)
- Cloudflare WAF: DDoS and bot protection at edge

---

## Image Storage

### Decision: Cloudflare R2 + CDN

| Alternative | Why Not |
|-------------|---------|
| S3 direct | R2 has zero egress to Cloudflare CDN |
| Vercel Blob | Cost at scale; less control over variants |

### Upload Flow

```mermaid
sequenceDiagram
    participant Admin
    participant API
    participant R2
    participant CDN

    Admin->>API: POST /media/presign
    API->>Admin: presigned URL + key
    Admin->>R2: PUT image directly
    Admin->>API: POST /products with image URL
    API->>API: Save URL in product_images
    CDN->>R2: Origin fetch on cache miss
```

### Planned Enhancements

- WebP/AVIF variants on upload (BullMQ job)
- Blur hash placeholders
- Image CDN cache headers: `max-age=31536000, immutable`

---

## Search Engine

### Decision: Meilisearch + AI Semantic Layer (planned)

| Layer | Role |
|-------|------|
| Meilisearch | Keyword search, facets, typo tolerance, < 50ms |
| AI layer (`packages/search`) | Query understanding, semantic ranking |

### Indexing

- BullMQ job on product create/update/delete
- Full reindex nightly (safety net)
- Fields: title, description, brand, category, age, price, tags

### Alternatives Considered

| Engine | Trade-off |
|--------|-----------|
| Elasticsearch | Operational overhead; overkill for 5K SKUs |
| PostgreSQL FTS | Adequate for small catalog; poor faceting at scale |
| Algolia | Cost at scale; Meilisearch self-hosted is cheaper |

---

## Caching

### Redis Layers

| Layer | TTL | Content |
|-------|-----|---------|
| Session | 7 days | User session data |
| Cart | 30 days | Guest cart by session ID |
| Catalog hot | 5 min | Category tree, featured products |
| API response | 1 min | Expensive aggregation endpoints |

### Fallback

In-memory store when Redis unavailable (development only; not production).

### CDN Caching

- Static assets: immutable cache
- ISR pages: Vercel edge cache
- API: `Cache-Control: private` except public catalog endpoints

---

## Queue System

### Decision: BullMQ on Redis

| Queue | Jobs |
|-------|------|
| `email` | Transactional emails via Resend |
| `search` | Meilisearch index updates |
| `webhooks` | Shiprocket, Cashfree callbacks |
| `ai` (planned) | Description generation, SEO, image tagging |
| `media` (planned) | Image variant generation |

### Reliability

- 3 retries with exponential backoff
- Dead letter queue for failed jobs
- Job monitoring in admin (planned)

---

## Payment Gateway

### Decision: Cashfree (India)

- UPI, cards, netbanking, wallets
- Webhook verification for payment status
- Refund API for returns

### Flow

```
Checkout → Create order (pending) → Cashfree session → Redirect → Webhook → Order confirmed
```

Idempotency keys on payment creation prevent duplicate charges.

---

## Shipping Integration

### Decision: Shiprocket

- PIN code serviceability check at checkout
- AWB generation on order fulfillment
- Webhook status updates → order timeline
- Rate calculation by weight/dimensions

---

## Email Service

### Decision: Resend (production) + Mailpit (development)

| Email type | Template |
|------------|----------|
| Order confirmation | Transactional |
| Shipping update | Transactional |
| Password reset | Transactional |
| Marketing | Opt-in only; separate unsubscribe |

### SMS (Future)

MSG91 or Twilio India for OTP and shipping SMS.

---

## Analytics

### Planned Architecture (`packages/analytics`)

| Layer | Tool |
|-------|------|
| Product analytics | PostHog or Plausible (privacy-friendly) |
| Business metrics | Admin dashboard from `analytics` module |
| Event schema | Typed events in `packages/analytics` |

### Key Events

`page_view`, `product_view`, `add_to_cart`, `checkout_started`, `purchase`, `search`

---

## Monitoring & Logging

### Current State

Console logs only. Env vars for Sentry/PostHog exist but not wired.

### Target State

| Concern | Tool |
|---------|------|
| Error tracking | Sentry (API + Next.js) |
| APM | Sentry performance or Datadog |
| Logs | Structured JSON → Railway logs / Logtail |
| Uptime | Better Uptime or Checkly |
| Health | `/v1/health` + dependency checks (DB, Redis, Meili) |

---

## CI/CD

```mermaid
flowchart LR
    PR[Pull Request] --> CI[GitHub Actions\nlint typecheck test build]
    CI --> Review[Code Review]
    Review --> Merge[Merge to main]
    Merge --> DeployWeb[Vercel Deploy\nweb + admin]
    Merge --> DeployAPI[Railway Deploy\napi]
```

### Environments

| Env | Purpose |
|-----|---------|
| Local | Docker Compose (Postgres, Redis, Meili, Mailpit) |
| Preview | Vercel preview per PR |
| Staging | Railway staging + Vercel staging (planned) |
| Production | Railway + Vercel production |

---

## Security

| Control | Implementation |
|---------|----------------|
| Transport | HTTPS everywhere |
| Headers | Helmet.js |
| Input validation | class-validator (API) + Zod (client) |
| SQL injection | Drizzle parameterized queries |
| XSS | React escaping; CSP headers |
| CSRF | SameSite cookies; CSRF token on mutations (planned) |
| Secrets | Env vars; never in frontend |
| Audit | `audit` module logs admin mutations |
| WAF | Cloudflare |
| Dependencies | `pnpm audit` in CI |

---

## Performance

### Targets

| Metric | Target |
|--------|--------|
| Lighthouse Performance | 95+ |
| LCP | < 2s |
| INP | < 200ms |
| CLS | < 0.05 |
| TTFB | < 200ms |
| API p95 | < 300ms |

### Strategies

- ISR/SSG for catalog pages
- Image optimization (WebP, srcset, lazy load)
- Code splitting per route
- Redis caching for hot API paths
- DB query optimization and index audit
- CDN for all static and media assets

---

## Scaling Strategy

| Stage | Users | Actions |
|-------|-------|---------|
| Launch | 0–2K concurrent | Single API instance, single DB |
| Growth | 2K–10K | Horizontal API replicas, Redis cluster, CDN tuning |
| Scale | 10K–50K | Read replicas, Meilisearch cluster, connection pooling |
| Enterprise | 50K+ | Service extraction, multi-region CDN, DB sharding evaluation |

---

## Backup & Disaster Recovery

| Asset | Backup | RTO | RPO |
|-------|--------|-----|-----|
| PostgreSQL | Railway daily automated + manual before migrations | 4 hours | 24 hours |
| R2 media | Versioning enabled; cross-region replication (planned) | 8 hours | 0 (versioned) |
| Meilisearch | Rebuild from PostgreSQL (source of truth) | 2 hours | N/A |
| Redis | Ephemeral; rebuild from DB | 1 hour | Acceptable loss |

### Disaster Scenarios

1. **DB failure:** Restore from backup; replay missed orders from payment webhooks
2. **API failure:** Railway auto-restart; multi-instance failover
3. **R2 outage:** Serve stale CDN cache; queue uploads
4. **Region outage:** Cloudflare anycast mitigates; multi-region API (future)

---

## Related Documents

- [Architecture Overview](overview.md)
- [Project Structure](../engineering/project-structure.md)
- [AI Strategy](../ai/strategy.md)
- [Deployment](../deployment/README.md)
- [apps/api/docs/](../../apps/api/docs/README.md)
