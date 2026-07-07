# apps/api — Architecture

## Pattern

NestJS modular monolith. Each feature is a self-contained module.

## Module Anatomy

```
modules/{feature}/
  {feature}.module.ts       # Module definition, imports
  {feature}.controller.ts   # HTTP routes, DTO validation
  {feature}.service.ts      # Business logic
  {feature}.repository.ts   # Database queries (where needed)
  dto/                      # Request/response DTOs
```

## Cross-Cutting Concerns

| Concern | Location |
|---------|----------|
| Auth guards | `common/guards/jwt-auth.guard.ts` |
| Permissions | `common/guards/permissions.guard.ts` |
| Response format | `common/interceptors/api-response.interceptor.ts` |
| Exception handling | `common/filters/` |
| Config | `config/config.service.ts`, `config/env.schema.ts` |
| Redis | `redis/` |
| Queue | BullMQ module registration |

## Request Lifecycle

```mermaid
sequenceDiagram
    participant C as Client
    participant G as Guards
    participant Ctrl as Controller
    participant Svc as Service
    participant Repo as Repository
    participant DB as PostgreSQL

    C->>G: HTTP Request + JWT
    G->>G: Validate token + permissions
    G->>Ctrl: Authorized request
    Ctrl->>Ctrl: Validate DTO
    Ctrl->>Svc: Call business method
    Svc->>Repo: Data access
    Repo->>DB: Drizzle query
    DB->>Repo: Result
    Repo->>Svc: Entity
    Svc->>Ctrl: Response DTO
    Ctrl->>C: JSON envelope
```

## Background Jobs

BullMQ queues registered in module providers. Workers process:

- `email` — Resend transactional emails
- `search` — Meilisearch index updates
- `webhooks` — Async webhook processing
- `ai` (planned) — AI generation jobs

## External Integrations

| Service | Module | Pattern |
|---------|--------|---------|
| Cashfree | `payments` | REST + webhooks |
| Shiprocket | `shipping` | REST + webhooks |
| Cloudflare R2 | `media` | S3 SDK presigned URLs |
| Resend | `notifications` | REST API |
| Meilisearch | `search` | Index API |
| OpenAI | `ai` (planned) | REST via AI Gateway |
