# apps/admin — Architecture

## Pattern

Next.js 15 App Router with client-heavy interactive dashboards.

## Layers

| Layer | Location | Role |
|-------|----------|------|
| Routes | `app/(dashboard)/` | Admin pages per section |
| Auth | `app/(auth)/` | Login flow |
| Components | `components/` | DataTable, StatsCard, forms |
| API Client | `lib/api/` | Typed API calls to `/v1/admin/*` |
| Middleware | `middleware.ts` | Auth guard |

## Data Flow

```mermaid
flowchart LR
    Page[Dashboard Page] -->|React Query| APIClient[lib/api/index.ts]
    APIClient -->|Bearer admin_token| API[NestJS /v1/admin]
    Upload[ImageUploader] -->|presign| API
    Upload -->|PUT| R2[Cloudflare R2]
```

## Auth Flow

1. Login → `POST /v1/admin/auth/login`
2. Store `admin_token` in cookie + localStorage
3. Middleware checks token on all `(dashboard)` routes
4. API validates JWT + permissions per request

## State Management

- TanStack React Query for server state
- Local form state via react-hook-form
- No global client state store
