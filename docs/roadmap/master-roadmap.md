# Khilona Junction — Master Roadmap

**Document:** Master Roadmap (Deliverable 4)  
**Version:** 1.0  
**Last updated:** July 6, 2026

Phases 0–7 from planning through production launch. Incorporates gaps from the [Enterprise Readiness Report](../enterprise-readiness-report.md).

---

## Roadmap Overview

```mermaid
gantt
    title Khilona Junction Roadmap
    dateFormat YYYY-MM
    section Planning
    Phase 0 Vision           :done, p0, 2026-07, 1M
    section Build
    Phase 1 Foundation       :p1, after p0, 2M
    Phase 2 Storefront       :p2, after p1, 2M
    Phase 3 Admin            :p3, after p2, 3M
    section Intelligence
    Phase 4 AI Platform      :p4, after p3, 2M
    Phase 5 SEO Engine       :p5, after p3, 2M
    Phase 6 Analytics        :p6, after p4, 2M
    section Launch
    Phase 7 Hardening        :p7, after p5, 2M
```

---

## Phase 0 — Vision & Planning

| Field | Detail |
|-------|--------|
| **Objective** | Complete engineering blueprint before any production code |
| **Complexity** | M |
| **Dependencies** | None |
| **Status** | Complete |

### Deliverables

- [x] 9 master documentation deliverables
- [x] Documentation hub (`docs/README.md`)
- [x] Enterprise constitution
- [x] Per-folder `docs/` stubs for all apps and packages
- [x] Phase 0 approval checklist

### Risks

| Risk | Mitigation |
|------|------------|
| Documentation drift from code | Link folder stubs to master docs; review on each phase |
| Scope creep into implementation | Strict no-code rule for Phase 0 |

### Success Criteria

- All deliverables reviewed and approved
- Engineering team can begin Phase 1 without architectural ambiguity

---

## Phase 1 — Foundation

| Field | Detail |
|-------|--------|
| **Objective** | Harden monorepo, fix API/admin blockers, establish CI/CD and local dev reliability |
| **Complexity** | L |
| **Dependencies** | Phase 0 approval |
| **Estimated duration** | 2–3 weeks |

### Deliverables

**Phase A — API alignment (from readiness report):**

1. Normalize admin routes under `@Controller('admin/...')`
2. Add missing GET endpoints (dashboard, blogs, banners, media, auth/me)
3. Align PUT/PATCH conventions
4. Fix response DTOs (orders, dashboard, inventory, catalog)
5. Admin product list includes inactive products
6. Dashboard API mapped to admin client

**Infrastructure:**

7. Docker Compose reliable for Postgres, Redis, Meilisearch
8. GitHub Actions: lint, typecheck, test, build on every PR
9. Staging environment on Railway + Vercel preview
10. Environment validation (Zod schema) enforced
11. Sentry wired to API (basic)

### Dependencies

- Phase 0 documentation approved
- Railway and Vercel accounts configured
- Cloudflare R2 bucket and CORS policy

### Risks

| Risk | Mitigation |
|------|------------|
| Admin API mismatch deeper than reported | Prioritize P0 routes; incremental fixes |
| Redis unavailable in dev | Document Docker requirement; fail loudly without fallback in staging |

### Success Criteria

- Every admin page loads without generic error state
- `pnpm dev:all` works on clean machine with Docker
- CI green on main branch
- Swagger documents all admin endpoints

---

## Phase 2 — Customer Storefront

| Field | Detail |
|-------|--------|
| **Objective** | Premium customer web experience — catalog, cart, checkout end-to-end |
| **Complexity** | XL |
| **Dependencies** | Phase 1 (API alignment, auth) |
| **Estimated duration** | 3–4 weeks |

### Deliverables

1. Homepage with CMS-driven blocks, collections, trust signals
2. Mega navigation (age, category, brand, occasion)
3. PLP with filters, sort, pagination (Meilisearch)
4. PDP with gallery, variants, reviews, structured data
5. Cart with optimistic updates, coupon application
6. Checkout: address → shipping → Cashfree payment → confirmation
7. Guest checkout + account creation post-purchase
8. Order history and tracking (Shiprocket webhooks)
9. Wishlist (authenticated)
10. Design language applied — premium UI, not template aesthetic
11. Core Web Vitals: LCP < 2s on homepage and PDP
12. Playwright E2E: browse → cart → checkout (test mode)

### Dependencies

- Phase 1 API stable
- Cashfree sandbox credentials
- Shiprocket sandbox credentials
- Product data with images (Phase 3 media pipeline may overlap)

### Risks

| Risk | Mitigation |
|------|------------|
| Payment integration complexity | Use Cashfree hosted checkout first |
| Performance vs rich UI | Strict performance budget; skeleton loaders |
| Insufficient product data | Seed expanded catalog for testing |

### Success Criteria

- Complete purchase flow in staging with test payment
- Lighthouse Performance 90+ on homepage (95+ target by Phase 7)
- Mobile checkout completable in < 60 seconds

---

## Phase 3 — Enterprise Admin

| Field | Detail |
|-------|--------|
| **Objective** | Full admin CRUD, media pipeline, operational tooling |
| **Complexity** | XL |
| **Dependencies** | Phase 1 |
| **Estimated duration** | 3–4 weeks |

### Deliverables

**Phase B — Product + media:**

1. Presign upload wired in admin (R2 direct upload)
2. `ImageUploader` component
3. Product create/edit: variants, images, brand, `isActive`
4. `product_images` CRUD endpoints
5. R2 CORS for localhost + production

**Phase C — Remaining admin CRUD:**

6. Collections module (full CRUD)
7. Customers admin (read + detail)
8. Roles + Admins CRUD
9. Reports module
10. CMS: homepage, banners, blogs
11. Reviews approve/reject
12. Support ticket management
13. Settings + feature flags
14. Notifications broadcast
15. SEO admin panel
16. Inventory management
17. Order fulfillment workflow (AWB generation)

### Dependencies

- Phase 1 API alignment
- R2 bucket configured with CDN

### Risks

| Risk | Mitigation |
|------|------------|
| 21 admin sections = scope explosion | Priority matrix: P0 product/orders, P1 CMS, P2 reports |
| Image pipeline security | Presigned URLs with short TTL; content-type validation |

### Success Criteria

- Admin can create product with images and see it live on storefront
- Order lifecycle manageable entirely from admin
- All 21 admin sections functional (read minimum, write where applicable)

---

## Phase 4 — AI Platform

| Field | Detail |
|-------|--------|
| **Objective** | AI-assisted operations with human approval gates |
| **Complexity** | L |
| **Dependencies** | Phase 3 (product CMS, admin workflows) |
| **Estimated duration** | 2–3 weeks |

### Deliverables

1. `packages/ai` — prompts, schemas, gateway client
2. AI Gateway service in API (rate limits, cost tracking, model routing)
3. Product description generation → admin review → publish
4. SEO meta + FAQ generation → admin review
5. AI search (natural language query understanding)
6. Recommendation engine (collaborative + content-based)
7. Review summaries on PDP
8. Image auto-tagging → admin confirm
9. Customer AI assistant (support FAQ) with human escalation
10. BullMQ `ai` queue for batch jobs

### Dependencies

- OpenAI API key and budget limits
- Product catalog populated
- Admin approval UI from Phase 3

### Risks

| Risk | Mitigation |
|------|------------|
| AI cost overrun | Gateway rate limits; cache similar prompts |
| Low-quality generated content | Human approval required; prompt versioning |
| Hallucinated product info | Ground prompts in product attributes only |

### Success Criteria

- Admin can generate and approve product description in < 2 minutes
- AI search returns relevant results for 10 test natural language queries
- No AI-generated content live without `approved` status

---

## Phase 5 — SEO Engine

| Field | Detail |
|-------|--------|
| **Objective** | Enterprise organic search foundation |
| **Complexity** | M |
| **Dependencies** | Phase 2 (storefront pages), Phase 3 (SEO admin) |
| **Estimated duration** | 2 weeks |

### Deliverables

1. Meta title/description templates per page type
2. Canonical URLs on all pages
3. JSON-LD: Product, BreadcrumbList, Organization, FAQPage, ItemList
4. Dynamic sitemap generation (`/sitemap.xml` + sub-sitemaps)
5. `robots.txt` configuration
6. Programmatic pages: age hubs, occasion pages, brand pages
7. AI-assisted SEO workflow (from Phase 4)
8. Image alt text (AI-generated, human-approved)
9. Internal linking strategy in templates
10. Google Search Console integration

### Dependencies

- Storefront routes live
- Product/category/brand data populated

### Risks

| Risk | Mitigation |
|------|------------|
| Thin programmatic pages | Minimum content threshold; noindex low-value pages |
| Duplicate content | Canonical tags; consistent URL structure |

### Success Criteria

- Lighthouse SEO 100 on PDP and homepage
- Sitemap submitted to Search Console with 0 errors
- Rich results validation passes for Product schema

---

## Phase 6 — Analytics

| Field | Detail |
|-------|--------|
| **Objective** | Business intelligence and customer behavior insights |
| **Complexity** | M |
| **Dependencies** | Phase 2 (storefront events), Phase 3 (admin dashboard) |
| **Estimated duration** | 2 weeks |

### Deliverables

1. `packages/analytics` — typed event schemas
2. Client-side event tracking (page views, funnel events)
3. Server-side purchase confirmation events
4. Admin analytics dashboard: revenue, orders, top products, conversion funnel
5. AI inventory insights (slow movers, restock suggestions)
6. AI marketing suggestions dashboard
7. Export to CSV for reporting

### Dependencies

- Order data flowing
- Privacy policy updated for analytics

### Risks

| Risk | Mitigation |
|------|------------|
| PII in analytics events | Hash user IDs; no PII in event properties |
| Performance impact of tracking | Async event dispatch; batch where possible |

### Success Criteria

- Admin dashboard shows accurate revenue for last 30 days
- Conversion funnel visible: view → cart → checkout → purchase
- Events fire correctly in E2E test suite

---

## Phase 7 — Production Hardening

| Field | Detail |
|-------|--------|
| **Objective** | Launch-ready production deployment with enterprise ops |
| **Complexity** | L |
| **Dependencies** | Phases 2–6 substantially complete |
| **Estimated duration** | 2–4 weeks |

### Deliverables

**Phase D — Enterprise hardening (from readiness report):**

1. Redis + Meilisearch required in staging/prod (no in-memory fallback)
2. Sentry full integration (API + web + admin)
3. API integration tests per critical module
4. Admin E2E tests (login, product create, order view)
5. DB index audit on hot queries
6. Image optimization pipeline (WebP variants)
7. Production deployment: Vercel + Railway with secrets
8. Load testing (k6): 10K concurrent on catalog + checkout
9. Security review (OWASP top 10, dependency audit)
10. Permission seed alignment with controller decorators
11. Runbook dry-run (incident response, deployment rollback)
12. Brand rename: Toy E-com → Khilona Junction in codebase

### Dependencies

- All prior phases feature-complete
- Production credentials for all integrations
- Domain and SSL configured

### Risks

| Risk | Mitigation |
|------|------------|
| Load test reveals bottlenecks | Index audit and caching before load test |
| Security findings late | Start audit in Phase 5; fix incrementally |
| Launch delay | Define MVP cut line; defer P3 features |

### Success Criteria

- Stable production deployment with zero P0 bugs for 7 days
- Lighthouse Performance 95+, Accessibility 100, SEO 100
- Load test passes 10K concurrent users with p95 < 500ms
- All acceptance criteria from [Enterprise Constitution](../001-enterprise-constitution.md) met

---

## Priority Matrix (Cross-Phase)

| Priority | Item | Phase | Effort |
|----------|------|-------|--------|
| P0 | Admin API route alignment | 1 | M |
| P0 | Dashboard stats endpoint | 1 | S |
| P0 | Presign image upload | 3 | M |
| P0 | Checkout + payment | 2 | L |
| P1 | Product variants + images | 3 | L |
| P1 | Premium storefront UX | 2 | XL |
| P1 | Meilisearch indexing | 2 | M |
| P2 | AI description generation | 4 | M |
| P2 | SEO structured data | 5 | M |
| P3 | Load testing + Sentry | 7 | L |

---

## Estimated Total Effort

| Team size | Duration |
|-----------|----------|
| 1 developer | 16–22 weeks |
| 2 developers | 10–14 weeks |
| 3 developers | 8–10 weeks |

---

## Related Documents

- [Enterprise Constitution](../001-enterprise-constitution.md)
- [Enterprise Readiness Report](../enterprise-readiness-report.md)
- [Technical Architecture](../architecture/technical-architecture.md)
- [Phase 0 Checklist](../phase-0/README.md)
