# Toy E-commerce Platform — Enterprise Readiness Report

**Generated:** July 6, 2026  
**Repository:** `C:\Toy E com`  
**Purpose:** Full scan of tech stack, admin panel status, gaps, and roadmap to enterprise-grade production.

**Governing documents:** [Enterprise Constitution](001-enterprise-constitution.md) · [Master Roadmap](roadmap/master-roadmap.md) · [Documentation Hub](README.md)

> **Note:** Product brand is **Khilona Junction**. Codebase still uses "Toy E-com" naming until Phase 7 rebrand.

---

## 1. Executive Summary

Toy E-com is a **pnpm + Turborepo monorepo** for an Indian toy e-commerce platform. The **foundation is strong** (69-table PostgreSQL schema, NestJS API with 26 modules, Next.js storefront + admin, integrations for Cashfree/Shiprocket/R2/Meilisearch), but the **admin panel is largely scaffolded** — many pages exist in the UI while the API routes, response shapes, or CRUD flows do not align.

| Area | Status |
|------|--------|
| Database & schema | ✅ Strong (69 tables, migrations, seed) |
| API core (auth, health, guards) | ✅ Mostly working (recent fixes applied) |
| Customer storefront (web) | 🟡 Partial — pages exist, depends on API |
| Admin panel UI | 🟡 Shell exists for all 21 sections |
| Admin ↔ API integration | 🔴 **Major gaps** — most sections broken/partial |
| Product + image upload | 🔴 **Not end-to-end** — API partial, no upload UI |
| Background jobs (email, search) | 🟡 Requires Redis; disabled without Docker |
| Enterprise performance/ops | 🔴 Not yet — minimal tests, no Sentry/APM wired |

**Bottom line:** The project is ~**40% production-ready**. Schema and API modules are ahead of the admin integration layer. Making every admin section work with product/image upload requires a focused **Phase A: API alignment** then **Phase B: Admin CRUD + media** then **Phase C: Enterprise hardening**.

---

## 2. Tech Stack (Complete)

### 2.1 Monorepo & Tooling

| Tool | Version | Role |
|------|---------|------|
| **pnpm** | 9.15.0 | Workspace package manager |
| **Node.js** | ≥22 | Runtime |
| **Turborepo** | ^2.3.3 | Build/dev orchestration |
| **TypeScript** | ^5.7.2 | Language |
| **Prettier** | ^3.4.2 | Formatting |

**Workspace layout:**
```
apps/web      → Customer storefront (port 3000)
apps/admin    → Admin panel (port 3002)
apps/api      → NestJS REST API (port 3001, prefix /v1)
packages/db   → Drizzle ORM, migrations, seed
packages/types→ Shared Zod schemas & TypeScript types
packages/utils→ GST, currency, slug, crypto utilities
packages/ui   → Shared shadcn-style components
packages/config → ESLint, TypeScript, Tailwind configs
```

### 2.2 Frontend — Customer (`apps/web`)

| Technology | Version |
|------------|---------|
| Next.js (App Router) | ^15.1.2 |
| React | ^19.0.0 |
| Tailwind CSS | ^3.4.17 |
| TanStack React Query | ^5.62.8 |
| Zustand | cart state |
| react-hook-form + Zod | forms |
| framer-motion | animations |
| Playwright | E2E tests |

**Route groups:** `(shop)`, `(auth)`, `(account)`, `(checkout)`, `(content)`

### 2.3 Frontend — Admin (`apps/admin`)

| Technology | Version |
|------------|---------|
| Next.js (App Router) | ^15.1.2 |
| React | ^19.0.0 |
| TanStack React Query | ^5.62.8 |
| TanStack React Table | ^8.20.6 |
| react-hook-form + Zod | forms |
| Cookie + localStorage auth | `admin_token` |

**Middleware:** Redirects unauthenticated users to `/login`.

### 2.4 Backend API (`apps/api`)

| Technology | Version |
|------------|---------|
| NestJS | ^10.4.15 |
| Express | platform |
| Drizzle ORM + postgres.js | ^0.38.2 |
| class-validator / class-transformer | DTO validation |
| @nestjs/swagger | API docs at `/v1/docs` |
| @nestjs/throttler | 100 req/min global |
| helmet | security headers |
| passport-jwt + @nestjs/jwt | authentication |
| bcryptjs | password hashing |
| ioredis | cache |
| BullMQ | background queues |
| meilisearch | product search |
| @aws-sdk/client-s3 | Cloudflare R2 uploads |
| resend | transactional email |
| Zod | env validation |

**26 API modules:** auth, admin-auth, rbac, users, catalog, inventory, cart, wishlist, pricing, orders, payments, shipping, media, search, reviews, cms, notifications, support, seo, analytics, audit, settings, webhooks, health.

### 2.5 Database (`packages/db`)

| Item | Detail |
|------|--------|
| ORM | Drizzle |
| Database | PostgreSQL 16 |
| Tables | **69** across 10 domains |
| Migration | `packages/db/drizzle/0000_condemned_skin.sql` |
| Seed | Admin user, roles, sample data |

**Domains:** auth (15), catalog (16), inventory (2), commerce (8), payments (4), shipping (2), cms (10), engagement (4), support (6), platform (2).

### 2.6 Infrastructure & Integrations

| Service | Provider | Purpose |
|---------|----------|---------|
| PostgreSQL | Local Docker / Railway | Primary database |
| Redis | Local Docker / Railway | Cache, sessions, BullMQ |
| Meilisearch | Local Docker / Railway | Product search |
| Cloudflare R2 | Cloudflare | Media/images (S3-compatible) |
| Cashfree | External API | Payments (India) |
| Shiprocket | External API | Shipping & AWB |
| Resend | External API | Email |
| Mailpit | Docker (dev) | Local email capture |
| Vercel | Planned | Web + Admin hosting |
| Railway | Planned | API + DB + Redis hosting |

### 2.7 CI/CD & Testing

| Layer | Tool | Status |
|-------|------|--------|
| CI | GitHub Actions | lint, typecheck, test, build |
| API tests | Vitest | Minimal (health only) |
| Utils tests | Vitest | GST tests |
| Web E2E | Playwright | Basic storefront spec |
| Deploy workflows | Railway + Vercel | Placeholder (needs tokens) |
| Sentry / PostHog | Env vars only | **Not implemented** |

### 2.8 Authentication Model

**Customer auth:**
- JWT access token (15m) + refresh token (7d, stored hashed)
- OTP, email verify, password reset flows

**Admin auth:**
- Separate JWT (`JWT_ADMIN_SECRET`, 8h, `type: 'admin'`)
- Session tracking in `admin_sessions`
- Seed: `admin@toyecom.com` / `Admin@123456`

**RBAC:**
- Admin roles + permissions in DB
- `PermissionsGuard` on admin routes
- `super_admin` bypasses permission checks (recent fix)

**Global guards (order):** Throttler → JwtAuth → AdminAuth → Permissions

### 2.9 Dev Workarounds (Known)

| Workaround | File | Why |
|------------|------|-----|
| In-memory Redis fallback | `apps/api/src/redis/` | API works without Docker Redis |
| BullMQ disabled without Redis | `apps/api/src/queue/` | No background jobs locally |
| `scripts/dev.mjs` | `pnpm dev:all` | Windows path + build order issues |
| Email stub | auth helpers | Logs instead of sending without Resend |
| `pnpm dev:kill` | root package.json | Free ports 3000–3002 on Windows |

---

## 3. Architecture Diagram

```
┌─────────────────┐     ┌─────────────────┐
│   apps/web      │     │   apps/admin    │
│   Next.js 15    │     │   Next.js 15    │
│   :3000         │     │   :3002         │
└────────┬────────┘     └────────┬────────┘
         │    REST /v1           │
         └──────────┬────────────┘
                    ▼
         ┌─────────────────────┐
         │     apps/api        │
         │     NestJS 10       │
         │     :3001 /v1       │
         └──────────┬──────────┘
                    │
    ┌───────────────┼───────────────┬──────────────┐
    ▼               ▼               ▼              ▼
 PostgreSQL      Redis         Meilisearch    Cloudflare R2
 (Drizzle)     (cache/queue)    (search)        (media)
                    │
         ┌──────────┴──────────┐
         ▼                     ▼
    Cashfree              Shiprocket
    (payments)            (shipping)
         │
    Resend (email)
```

**API URL pattern for admin:**  
`{NEXT_PUBLIC_API_URL}/v1/admin{path}` → e.g. `http://localhost:3001/v1/admin/products`

---

## 4. Admin Panel — Section-by-Section Status

Legend: ✅ Working | 🟡 Partial | 🔴 Broken | ⬜ Missing backend

| # | Section | UI Page | API Status | CRUD | Notes |
|---|---------|---------|------------|------|-------|
| 1 | **Dashboard** | ✅ | 🔴 | — | Admin calls `/admin/dashboard/stats`; API has `/admin/analytics/dashboard`. Response shape mismatch. |
| 2 | **Reports** | ✅ | ⬜ | — | No reports module/controller at all. |
| 3 | **Orders** | ✅ | 🟡 | R only | List/detail work. No status update endpoint. Missing customer name/email in response. |
| 4 | **Products** | ✅ | 🟡 | CRU | Create/edit forms exist. List hides inactive products. No variants/images. Delete not in UI. |
| 5 | **Categories** | ✅ | 🟡 | R | List works. No create/edit/delete UI. Missing `productCount`. |
| 6 | **Brands** | ✅ | 🟡 | R | Same as categories. |
| 7 | **Collections** | ✅ | ⬜ | — | DB table exists. No API module. |
| 8 | **Coupons** | ✅ | 🟡 | R | List works. PUT vs PATCH mismatch. No delete endpoint. |
| 9 | **Inventory** | ✅ | 🟡 | R | List works. Adjust stock: wrong path/method/body. |
| 10 | **Customers** | ✅ | ⬜ | — | No admin customers API. |
| 11 | **Reviews** | ✅ | 🔴 | — | Path mismatch (`/reviews` vs `/reviews/pending`). Approve/reject paths differ. |
| 12 | **Homepage** | ✅ | 🔴 | — | Public `GET /homepage` only; admin expects `/admin/homepage`. |
| 13 | **Banners** | ✅ | 🔴 | C | Create API exists. No list endpoint. PUT vs PATCH. |
| 14 | **Blogs** | ✅ | 🔴 | C | Public list only. Admin list 404. PUT vs PATCH. |
| 15 | **SEO** | ✅ | 🔴 | — | Admin expects `/admin/seo`; API has redirects/metadata sub-routes. |
| 16 | **Notifications** | ✅ | 🔴 | — | Path mismatch (`/admin/notifications` vs `/notifications/admin/broadcast`). |
| 17 | **Support Tickets** | ✅ | 🔴 | U | Admin: `/admin/support/tickets`; API: `/support/admin/tickets`. |
| 18 | **Media Library** | ✅ | 🔴 | — | Only `POST /admin/media/presign` exists. No list/upload/delete. UI calls wrong `/upload`. |
| 19 | **Settings** | ✅ | 🟡 | R | GET works. PUT vs POST mismatch. Read-only UI. |
| 20 | **Roles** | ✅ | ⬜ | — | RBAC service only; no REST CRUD. |
| 21 | **Admins** | ✅ | ⬜ | — | Login only; no admin user management API. |
| 22 | **Audit Logs** | ✅ | 🟡 | R | List works. Missing `adminName` join. Limited pagination. |

### Summary counts

| Status | Count |
|--------|-------|
| ✅ Working | 0 (fully end-to-end) |
| 🟡 Partial | 9 |
| 🔴 Broken | 9 |
| ⬜ Missing backend | 5 |

---

## 5. Product & Image Upload — Deep Dive

### 5.1 Current product flow

```
Admin UI (products/new)
  → POST /v1/admin/products
  → catalog.service.createProduct()
  → Search queue job (needs Redis)
```

**What works:**
- Form with Zod validation
- Category dropdown
- POST creates product in DB
- Redirect to edit page

**What is broken/missing:**

| Issue | Impact |
|-------|--------|
| `isActive` defaults `false` | New products **disappear** from admin list (active-only filter) |
| No variant creation | Products cannot be purchased without variants |
| No brand selector in UI | `brandId` unused |
| No image upload | `product_images` table never populated from admin |
| Edit page `categoryId` hardcoded `''` | Category not shown on edit |
| No server-side Zod on create | Accepts `Record<string, unknown>` |
| List missing joins | No `brandName`, `imageUrl` in list response |

### 5.2 Image / media upload

**Backend (ready):**
```
POST /v1/admin/media/presign
Body: { filename, contentType, size }
Returns: { uploadUrl, key, publicUrl, expiresIn }
```

- R2 configured via env (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`)
- Validates: jpeg, png, webp, gif, mp4; max 10MB
- Uses AWS S3 presigned PUT URLs

**Frontend (not wired):**
- `mediaApi.upload` posts multipart to `/admin/media/upload` — **endpoint does not exist**
- No presign call in admin API client
- Media page is list-only (list also 404s)
- Product create/edit has **no image picker**

**Intended enterprise flow (not built):**
1. Admin selects image → call presign API
2. Browser PUTs file directly to R2 (fast, no API proxy)
3. Save `publicUrl` / `key` on product via `product_images` table
4. Optional: image optimization (WebP resize) via Worker or queue job
5. CDN via R2 public URL or custom domain

**CORS required on R2 bucket** for browser uploads from `localhost:3002`.

---

## 6. Cross-Cutting Issues

### 6.1 API route inconsistency

Admin client always prefixes `/admin`. Backend routes are inconsistent:

| Pattern | Example modules |
|---------|-----------------|
| `@Controller('admin/orders')` | orders, inventory, analytics, audit |
| `@Controller()` + `admin/...` in decorator | catalog, pricing, cms, settings |
| `@Controller('support')` + `admin/tickets` in path | support |
| `@Controller('notifications')` | notifications |
| No admin routes at all | collections, customers, roles, admins, reports |

### 6.2 HTTP method mismatch

Admin client uses **PUT** for updates. Backend often uses **PATCH**:
- Coupons, banners, blogs, settings, brands, categories, products (PUT added recently for some)

### 6.3 Response shape mismatch

Frontend TypeScript interfaces expect enriched DTOs. Backend returns raw DB rows:
- Orders: missing `customerName`, `customerEmail`, `itemCount`
- Dashboard: different field names entirely
- Inventory: missing `sku`, `productName`
- Categories/brands: missing `productCount`

### 6.4 Permission naming mismatch

| Seed data | Controller decorators |
|-----------|---------------------|
| `products.read`, `products.write` | `catalog:read`, `catalog:write` |
| `orders.read`, `orders.write` | `orders:read`, `orders:write` |

Only `super_admin` works reliably until permissions are aligned.

### 6.5 Missing endpoints

- `GET /v1/admin/auth/me` — sidebar profile breaks
- Collections, customers, roles, admins, reports — entire modules missing

### 6.6 Admin UI is mostly read-only

Except **Products (create/edit)**, all sections are table views with no forms for create/update/delete.

---

## 7. Enterprise Gaps (Performance, Security, Ops)

| Category | Current state | Enterprise target |
|----------|---------------|-------------------|
| **Caching** | Redis with in-memory fallback | Redis cluster, cache warming, CDN for static/media |
| **Search** | Meilisearch + queue (needs Redis) | Indexed on product CRUD, faceted search, typo tolerance |
| **Background jobs** | BullMQ (email, search, webhooks) | Dead letter queues, retries, monitoring |
| **Image delivery** | R2 presign only | CDN, WebP variants, lazy loading, blur placeholders |
| **API performance** | No pagination standardization | Cursor pagination, DB indexes audit, N+1 query fixes |
| **Rate limiting** | Global 100/min | Per-route, per-IP, per-user tiers |
| **Observability** | Console logs | Sentry, structured logging, APM, health dashboards |
| **Testing** | 2 test files | Unit + integration + E2E for all critical flows |
| **Security** | JWT, helmet, throttler | CSRF, input sanitization, secrets rotation, WAF |
| **Multi-tenant** | Single store | N/A unless required |
| **Audit trail** | Table + partial API | Full admin action logging on all mutations |
| **Deployment** | CI skeleton | Blue-green, staging env, DB backups, runbooks |

---

## 8. Recommended Roadmap

### Phase A — Fix blockers (1–2 weeks)

**Goal:** Every admin page loads without "Something went wrong."

1. Normalize all admin routes under `@Controller('admin/...')`
2. Add missing GET endpoints (dashboard alias, blogs list, banners list, media list, auth/me)
3. Align PUT/PATCH (support both or standardize on PATCH)
4. Fix response DTOs (orders, dashboard, inventory, catalog lists)
5. Admin product list: include inactive products
6. Map dashboard API to `/admin/dashboard/stats` or update admin client

### Phase B — Product + media (1–2 weeks)

**Goal:** Full product CRUD with images, sellable on storefront.

1. Wire presign upload in admin (replace fake `/upload`)
2. Build `ImageUploader` component (presign → PUT to R2 → save URL)
3. Product create: variants, images, brand, `isActive` toggle
4. `product_images` CRUD endpoints
5. R2 CORS policy for localhost + production domains
6. Fix edit page category/brand prefill

### Phase C — Remaining admin CRUD (2–3 weeks)

1. Collections module (full CRUD)
2. Customers admin list (read-only + detail)
3. Roles + Admins CRUD
4. Reports module
5. CMS: homepage, banners, blogs (full admin CRUD)
6. Reviews approve/reject UI
7. Support ticket status updates
8. Settings edit form + feature flags
9. Notifications broadcast UI
10. SEO admin panel wired to existing sub-routes

### Phase D — Enterprise hardening (2–4 weeks)

1. Redis + Meilisearch required in staging/prod
2. Sentry + structured logging
3. API integration tests per module
4. Admin E2E tests (login, product create, order view)
5. DB index audit on hot queries
6. Image optimization pipeline
7. Deployment to Vercel + Railway with env secrets
8. Load testing (k6 or Artillery) on catalog + checkout
9. Security review (OWASP, dependency audit)
10. Permission seed alignment with controller decorators

---

## 9. Priority Matrix

| Priority | Item | Effort | Impact |
|----------|------|--------|--------|
| P0 | Fix admin API route alignment | Medium | Unblocks all pages |
| P0 | Dashboard stats endpoint + shape | Low | First impression |
| P0 | Product list shows inactive | Low | Product workflow |
| P0 | Presign image upload wired | Medium | Core e-commerce |
| P1 | Product variants + images | High | Sellable products |
| P1 | Orders status update | Medium | Operations |
| P1 | Collections API | Medium | Merchandising |
| P1 | Customers admin API | Medium | Support |
| P2 | Roles/Admins CRUD | Medium | Multi-admin |
| P2 | CMS full CRUD | High | Content marketing |
| P2 | Reports | Medium | Business intelligence |
| P3 | Sentry, tests, load testing | High | Enterprise ops |

---

## 10. File Reference (Key Paths)

| Path | Purpose |
|------|---------|
| `apps/admin/lib/api/index.ts` | All admin API client calls |
| `apps/admin/lib/api-client.ts` | Base URL + `/admin` prefix |
| `apps/admin/app/(dashboard)/**` | Admin pages |
| `apps/api/src/modules/**` | API controllers & services |
| `apps/api/src/modules/media/media.service.ts` | R2 presign logic |
| `apps/api/src/modules/catalog/` | Products, categories, brands |
| `packages/db/src/schema/` | 69-table Drizzle schema |
| `packages/db/src/seed.ts` | Admin seed data |
| `scripts/dev.mjs` | Windows dev orchestrator |
| `.env` / `.env.example` | Environment config |
| `docker/docker-compose.yml` | Local Postgres, Redis, Meilisearch |

---

## 11. Local Development Quick Reference

```bash
# Start infrastructure
docker compose -f docker/docker-compose.yml up -d

# Database
pnpm db:migrate
pnpm db:seed

# Dev servers
pnpm dev:all

# URLs
# Web:     http://localhost:3000
# Admin:   http://localhost:3002
# API:     http://localhost:3001/v1
# Swagger: http://localhost:3001/v1/docs
# Admin login: admin@toyecom.com / Admin@123456
```

---

## 12. Conclusion

The Toy E-com codebase has a **solid architectural foundation** suitable for enterprise scale, but the **admin panel integration layer is incomplete**. The database schema and API modules are significantly ahead of what the admin UI can actually use.

**To reach enterprise level with full product/image upload:**

1. **Align APIs** — fix routes, methods, and response shapes (Phase A)
2. **Build media pipeline** — presign upload end-to-end (Phase B)
3. **Complete CRUD** — every admin section with forms (Phase C)
4. **Harden for production** — Redis, search, tests, monitoring, deploy (Phase D)

Estimated total effort: **6–10 weeks** for a small team to reach production-grade admin + storefront with enterprise ops.

---

*This report can be shared with planning tools (e.g. ChatGPT) to decide implementation order and resource allocation.*
