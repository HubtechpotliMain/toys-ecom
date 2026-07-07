# Khilona Junction — Project Structure

**Document:** Project Structure (Deliverable 8)  
**Version:** 1.0  
**Last updated:** July 6, 2026

Complete monorepo layout — current state and planned evolution.

---

## Monorepo Overview

| Tool | Purpose |
|------|---------|
| pnpm workspaces | Package management |
| Turborepo | Build orchestration and caching |
| TypeScript | Strict typing across all packages |

```
khilona-junction/          (repository root)
├── apps/                  # Deployable applications
├── packages/              # Shared libraries
├── docs/                  # Master documentation hub
├── scripts/               # Dev and build scripts
├── docker/                # Docker Compose and Dockerfiles
├── .github/workflows/     # CI/CD
├── turbo.json
├── pnpm-workspace.yaml
└── package.json
```

---

## apps/

Deployable applications. Each has its own `docs/` directory.

### apps/web — Customer Storefront

| Attribute | Detail |
|-----------|--------|
| **Purpose** | Public-facing ecommerce storefront |
| **Tech** | Next.js 15, React 19, Tailwind, TanStack Query, Zustand |
| **Port** | 3000 (dev) |
| **Deploy** | Vercel |
| **Docs** | [apps/web/docs/README.md](../../apps/web/docs/README.md) |

**Responsibilities:**

- Product discovery, search, PDP, cart, checkout
- Customer auth and account management
- SEO rendering (ISR, JSON-LD, sitemaps)
- Performance optimization (Core Web Vitals)

**Dependencies:** `packages/ui`, `packages/types`, `packages/utils`, API (`apps/api`)

**Public API:** None (consumes REST API)

---

### apps/admin — Admin Panel

| Attribute | Detail |
|-----------|--------|
| **Purpose** | Internal operations and merchandising |
| **Tech** | Next.js 15, React 19, TanStack Table, react-hook-form |
| **Port** | 3002 (dev) |
| **Deploy** | Vercel |
| **Docs** | [apps/admin/docs/README.md](../../apps/admin/docs/README.md) |

**Responsibilities:**

- Product, catalog, inventory CRUD
- Order management and fulfillment
- CMS (homepage, banners, blogs)
- User/role management, settings, reports
- AI content review and approval

**Dependencies:** `packages/ui`, `packages/types`, `packages/utils`, API

---

### apps/api — REST API

| Attribute | Detail |
|-----------|--------|
| **Purpose** | Business logic, data access, integrations |
| **Tech** | NestJS 10, Drizzle, BullMQ, passport-jwt |
| **Port** | 3001 (dev), prefix `/v1` |
| **Deploy** | Railway (Docker) |
| **Docs** | [apps/api/docs/README.md](../../apps/api/docs/README.md) |

**Responsibilities:**

- All business logic and data persistence
- Authentication and authorization
- External integrations (Cashfree, Shiprocket, R2, Resend, OpenAI)
- Background job processing
- Swagger API documentation

**Dependencies:** `packages/db`, `packages/types`, `packages/utils`

**Public API:** REST at `/v1/*`, Swagger at `/v1/docs`

---

## packages/

Shared libraries. Imported by apps; never deployed independently.

### packages/db — Database (Exists)

| Attribute | Detail |
|-----------|--------|
| **Purpose** | Drizzle ORM schema, migrations, seed |
| **Tables** | 69 across 10 domains |
| **Docs** | [packages/db/docs/README.md](../../packages/db/docs/README.md) |

**Responsibilities:**

- Schema definition (`src/schema/`)
- Migration generation and application
- Seed data for development
- Database client export

**Public API:** `db` client, schema exports, migration scripts

---

### packages/ui — Design System (Exists)

| Attribute | Detail |
|-----------|--------|
| **Purpose** | Shared shadcn/ui components and design tokens |
| **Docs** | [packages/ui/docs/README.md](../../packages/ui/docs/README.md) |

**Responsibilities:**

- Button, Input, Dialog, Table, and other primitives
- Khilona Junction design token application
- Accessibility-compliant components

**Public API:** Component exports from `src/components/`

---

### packages/types — Shared Types (Exists)

| Attribute | Detail |
|-----------|--------|
| **Purpose** | Zod schemas and TypeScript types shared across apps |
| **Docs** | [packages/types/docs/README.md](../../packages/types/docs/README.md) |

**Responsibilities:**

- API request/response types
- Form validation schemas
- Domain enums and constants

**Public API:** Type and schema exports from `src/`

---

### packages/utils — Utilities (Exists)

| Attribute | Detail |
|-----------|--------|
| **Purpose** | Pure utility functions |
| **Docs** | [packages/utils/docs/README.md](../../packages/utils/docs/README.md) |

**Responsibilities:**

- GST calculation
- Currency formatting (INR)
- Slug generation
- Crypto helpers

**Public API:** Function exports from `src/`

---

### packages/config — Tooling Config (Exists)

| Attribute | Detail |
|-----------|--------|
| **Purpose** | Shared ESLint, TypeScript, Tailwind configurations |
| **Docs** | [packages/config/docs/README.md](../../packages/config/docs/README.md) |

**Responsibilities:**

- `eslint/` — ESLint configs per app type
- `typescript/` — tsconfig bases
- `tailwind/` — Tailwind preset with KJ tokens

**Public API:** Config file paths referenced in app configs

---

### packages/ai — AI Platform (Planned, Phase 4)

| Attribute | Detail |
|-----------|--------|
| **Purpose** | AI prompts, schemas, gateway client |
| **Docs** | Documented here; `docs/` created when package exists |

**Responsibilities:**

- Versioned prompt templates
- Zod input/output schemas for AI responses
- OpenAI gateway client wrapper
- BullMQ job type definitions

---

### packages/search — Search (Planned, Phase 4)

| Attribute | Detail |
|-----------|--------|
| **Purpose** | Meilisearch client, indexing, ranking |
| **Docs** | Documented here; created in Phase 4 |

**Responsibilities:**

- Index schema and field configuration
- Product indexing/deindexing functions
- Faceted search query builder
- AI semantic ranking integration

---

### packages/analytics — Analytics (Planned, Phase 6)

| Attribute | Detail |
|-----------|--------|
| **Purpose** | Typed event schemas and tracking utilities |
| **Docs** | Documented here; created in Phase 6 |

**Responsibilities:**

- Event type definitions
- Client-side tracking helpers
- Server-side event validation

---

## docs/

Master documentation hub. See [docs/README.md](../README.md).

| Directory | Contents |
|-----------|----------|
| `business/` | Business vision |
| `product/` | Product vision |
| `architecture/` | Technical architecture |
| `roadmap/` | Master roadmap |
| `design/` | Design language |
| `ai/` | AI strategy |
| `seo/` | SEO strategy |
| `engineering/` | Standards, project structure |
| `deployment/` | Deployment runbooks |
| `database/` | Schema reference |
| `api/` | API reference |
| `runbooks/` | Operational runbooks |
| `phase-0/` | Phase 0 checklist |

---

## scripts/

| Script | Purpose |
|--------|---------|
| `dev.mjs` | Windows-compatible dev orchestrator |
| `gen-part*.mjs` | API code generation helpers (api only) |

---

## docker/

| File | Purpose |
|------|---------|
| `docker-compose.yml` | Local Postgres, Redis, Meilisearch, Mailpit |
| `Dockerfile.api` | Production API container image |

---

## tests/

| Location | Purpose |
|----------|---------|
| `apps/web/e2e/` | Playwright storefront E2E |
| `apps/api/test/` | API integration tests (expand) |
| `packages/utils/src/*.test.ts` | Unit tests |

**Planned:** Root `tests/` for cross-app integration and load tests.

---

## Dependency Graph

```mermaid
flowchart BT
    config[packages/config]
    types[packages/types]
    utils[packages/utils]
    db[packages/db]
    ui[packages/ui]
    api[apps/api]
    web[apps/web]
    admin[apps/admin]

    api --> db
    api --> types
    api --> utils
    web --> ui
    web --> types
    web --> utils
    admin --> ui
    admin --> types
    admin --> utils
    ui --> config
    web --> config
    admin --> config
    api --> config
```

---

## Folder Documentation Standard

Every major folder contains `docs/README.md` explaining:

1. Purpose
2. Responsibilities
3. Public APIs
4. Internal flow
5. Dependencies
6. Performance considerations
7. Security considerations
8. Best practices
9. Future improvements
10. Known limitations
11. Testing strategy

---

## Related Documents

- [Technical Architecture](../architecture/technical-architecture.md)
- [Engineering Standards](standards.md)
- [Documentation Hub](../README.md)
