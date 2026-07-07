# Architecture Overview

> **Full specification:** [Technical Architecture](technical-architecture.md)

## System Design

The platform follows a **modular monolith** architecture with clear separation between presentation (Next.js apps) and business logic (NestJS API).

### Components

| Component | Technology | Purpose |
|-----------|-----------|---------|
| Customer Web | Next.js 15 App Router | SEO-optimized storefront |
| Admin Panel | Next.js 15 App Router | Internal management UI |
| API | NestJS 10 | REST API with JWT auth |
| Database | PostgreSQL 16 + Drizzle ORM | Primary data store |
| Cache | Redis 7 | Sessions, cart, hot data |
| Search | Meilisearch 1.11 | Product search & autocomplete |
| Queue | BullMQ | Async jobs (email, indexing) |
| Media | Cloudflare R2 | Product images & videos |
| Payments | Cashfree | Payment gateway |
| Shipping | Shiprocket | Logistics & tracking |
| Email | Resend | Transactional emails |

### Request Flow

1. Client (web/admin) sends request to NestJS API with JWT
2. Guards validate auth & permissions
3. Service layer executes business logic
4. Repository layer queries PostgreSQL via Drizzle
5. Redis cache checked/set for hot paths
6. Domain events dispatched to BullMQ for async processing

### Module Structure (API)

Feature modules: `auth`, `admin-auth`, `rbac`, `users`, `catalog`, `inventory`, `cart`, `wishlist`, `pricing`, `orders`, `payments`, `shipping`, `media`, `search`, `reviews`, `cms`, `notifications`, `support`, `seo`, `analytics`, `audit`, `settings`, `webhooks`, `health`

Each module contains: controller, service, repository (where applicable), DTOs.
