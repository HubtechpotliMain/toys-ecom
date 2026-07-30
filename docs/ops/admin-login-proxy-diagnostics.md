# Production diagnostics — Admin login proxy (2026-07-30)

## Exact root cause

**Primary:** Admin Vercel proxy transparently forwarded Nest gzip responses. On successful (large) login payloads (≥1024 bytes), Railway sets `Content-Encoding: gzip`. Node `fetch` on Vercel decompresses the body but the proxy still forwarded `Content-Encoding`. The browser then failed while reading the body (`response.text()`), throwing a raw `TypeError`. The login form mapped that to the generic “admin proxy could not contact the backend” message — which incorrectly implicated `API_URL`.

Wrong-password responses are tiny (~93 bytes) and skip gzip, so curl/smoke tests with invalid credentials looked healthy.

**Secondary risks:** multi-`Set-Cookie` coalescing in the proxy; no POST retry; login rate limit (10/min); Redis memory-fallback (degraded, not crash).

## Request flow (where it failed)

```
Browser POST /api/backend/admin/auth/login
  → apps/admin/app/api/backend/[...path]/route.ts  (FAILED HERE on response decode)
  → https://toy-junction-production.up.railway.app/v1/admin/auth/login
  → AdminAuthController → service → Postgres
```

Railway Nest **was reachable**. Failure was between proxy response headers and browser body decode.

## API URL inventory (admin production)

| Location | Value / behavior |
|---|---|
| `apps/admin/lib/api-base.ts` | Default `https://toy-junction-production.up.railway.app/v1` |
| Vercel `API_URL` | Same Railway URL (server proxy) |
| Vercel `NEXT_PUBLIC_API_URL` | Same (browser still uses `/api/backend`) |
| Browser runtime | Always `/api/backend` on non-localhost |

One production upstream. No axios. No `BACKEND_URL`.

## Code changes shipped

1. **Proxy harden** (`apps/admin/app/api/backend/[...path]/route.ts`)
   - Force `Accept-Encoding: identity`
   - Strip `content-encoding` / `content-length`
   - Buffer body; preserve multi `Set-Cookie`
   - Classify timeout/DNS/refused/TLS errors
   - Log incoming→outgoing + status + ms
   - Retry GET once after 500ms

2. **Client errors** (`api-client.ts`, `login-form.tsx`) — exact decode/network reasons

3. **API diagnostics**
   - Startup logs: PORT, NODE_ENV, Redis, Meili, queues, health URLs
   - `GET /v1/debug/runtime`
   - `/v1/health` + `/ready` return **503** when database offline
   - Meilisearch reports `disabled` when not configured

## Railway checklist (you)

- Health path: `/v1/health/live` (startup) or `/v1/health/ready` (after 503 fix)
- Confirm `PORT` is Railway-injected (app already uses `process.env.PORT`)
- Critical env: `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`
- Operational: `CORS_ORIGINS` includes `https://admin.khilonajunction.com`
- Optional: Redis / Meilisearch — **do not block startup** (Redis → memory fallback; Meili soft-init)
- Avoid duplicate migrate-on-boot if Railway release command already migrates

## Vercel checklist (you)

- `API_URL=https://toy-junction-production.up.railway.app/v1` (already set)
- Redeploy admin after this fix (required for proxy change)
- Inspect function logs for `admin-proxy` / `admin-proxy-error` JSON lines

## Redis / Meilisearch

| Service | Blocks Nest listen? | Login impact |
|---|---|---|
| Redis | No (memory fallback) | Sessions/rate-limit less durable; login still works |
| Meilisearch | No (soft init) | None for login |

## Production readiness score

**7.5 / 10** after this fix (was ~5 for admin login path). Remaining: Docker HEALTHCHECK hardcoded `:3001`, readiness Meili noise, login rate-limit UX, duplicate migrations.
