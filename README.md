# Toy E-commerce Platform

Production-grade monorepo for a toy e-commerce platform built with Next.js 15, NestJS, PostgreSQL, Redis, Meilisearch, Cashfree, and Shiprocket.

## Architecture

```
apps/web     → Customer storefront (Vercel, port 3000)
apps/admin   → Admin panel (Vercel, port 3002)
apps/api     → REST API (Railway, port 3001)
packages/db  → Drizzle ORM schema & migrations
packages/ui  → Shared shadcn/ui components
packages/types → Shared Zod schemas & TypeScript types
packages/utils → GST, currency, slug utilities
```

## Prerequisites

- Node.js 22+
- pnpm 9+
- Docker (for local PostgreSQL, Redis, Meilisearch)

## Quick Start

```bash
# Install dependencies
pnpm install

# Start infrastructure
docker compose -f docker/docker-compose.yml up -d

# Copy environment file
cp .env.example .env

# Run database migrations & seed
pnpm db:migrate
pnpm db:seed

# Start all apps in development
pnpm dev
```

| Service    | URL                          |
|------------|------------------------------|
| Web        | http://localhost:3000        |
| Admin      | http://localhost:3002        |
| API        | http://localhost:3001/v1     |
| Swagger    | http://localhost:3001/v1/docs|
| Mailpit    | http://localhost:8025        |

**Default admin credentials:** `admin@toyecom.com` / `Admin@123456`

## Scripts

| Command           | Description                    |
|-------------------|--------------------------------|
| `pnpm dev`        | Start all apps in dev mode     |
| `pnpm build`      | Build all packages and apps    |
| `pnpm typecheck`  | Run TypeScript checks          |
| `pnpm test`       | Run unit & integration tests   |
| `pnpm db:generate`| Generate Drizzle migrations    |
| `pnpm db:migrate` | Apply database migrations      |
| `pnpm db:seed`    | Seed initial data              |

## Deployment

- **Web & Admin:** Vercel (see `.github/workflows/deploy-web.yml`)
- **API:** Railway (see `.github/workflows/deploy-api.yml` and `docker/Dockerfile.api`)
- **Database:** Railway PostgreSQL
- **Cache:** Railway Redis
- **Search:** Railway Meilisearch
- **Media:** Cloudflare R2 + CDN

See [docs/runbooks/deployment.md](docs/runbooks/deployment.md) for full deployment guide.

## Documentation

- [Documentation Hub](docs/README.md)
- [Enterprise Constitution](docs/001-enterprise-constitution.md)
- [Business Vision](docs/business/vision.md)
- [Product Vision](docs/product/vision.md)
- [Technical Architecture](docs/architecture/technical-architecture.md)
- [Master Roadmap](docs/roadmap/master-roadmap.md)
- [Design Language](docs/design/design-language.md)
- [AI Strategy](docs/ai/strategy.md)
- [SEO Strategy](docs/seo/strategy.md)
- [Engineering Standards](docs/engineering/standards.md)
- [Enterprise Readiness Report](docs/enterprise-readiness-report.md)
- [Architecture Overview](docs/architecture/overview.md)
- [Database Schema](docs/database/schema.md)
- [API Reference](docs/api/README.md)
- [Deployment Runbook](docs/runbooks/deployment.md)
- [Incident Response](docs/runbooks/incident-response.md)

## License

Proprietary — All rights reserved.
