# apps/web — Architecture

## Pattern

Next.js 15 App Router with Server Components as default.

## Layers

| Layer | Location | Role |
|-------|----------|------|
| Routes | `app/` | Page components, layouts, loading/error states |
| Components | `components/` | Domain-grouped UI (`products/`, `cart/`, `checkout/`) |
| Hooks | `hooks/` | Client-side state (`useCart`, `useAuth`) |
| Lib | `lib/` | API client, auth helpers, JSON-LD, utils |
| State | Zustand | Cart persistence |

## Data Flow

```mermaid
flowchart LR
    SC[Server Component] -->|fetch| API[REST API]
    CC[Client Component] -->|React Query| API
    CC -->|optimistic| Zustand[Zustand Cart]
    Zustand -->|sync| API
```

## Auth

- Server: `lib/auth-server.ts` reads JWT from cookie
- Client: `lib/auth-client.ts` for login/logout mutations
- Middleware: protect `/account/*` routes

## Caching

- ISR: product and category pages with `revalidate` tags
- React Query: `staleTime` 60s for catalog lists
- Static: policy pages at build time

See [rendering.md](rendering.md) and [performance.md](performance.md).
