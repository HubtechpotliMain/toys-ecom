# Phase 10.3 — AI Infrastructure

## Scope

- **Job queue** — BullMQ worker on `ai` queue, `ai_jobs` table, sync fallback when Redis is down
- **Redis cache** — response cache stats + invalidation API
- **Streaming** — SSE endpoint `POST /admin/ai/stream` with provider failover
- **Retry / failover** — per-provider retries, then cross-provider chain from DB priority
- **Cost tracking** — daily/module/provider rollups from `ai_request_logs` + `ai_cost_daily`

## Schema

Migration: `database/drizzle/0028_ai_infrastructure.sql`

- `ai_jobs` — async job state, progress, dead-letter
- `ai_cost_daily` — optional rollup table (upsert via `POST /admin/ai/cost/rollup`)

## API

| Method | Path | Permission |
|--------|------|------------|
| POST | `/admin/ai/jobs` | `ai:write` |
| GET | `/admin/ai/jobs` | `ai:read` |
| GET | `/admin/ai/jobs/:id` | `ai:read` |
| POST | `/admin/ai/jobs/:id/cancel` | `ai:write` |
| GET | `/admin/ai/cost` | `ai:cost` |
| POST | `/admin/ai/cost/rollup` | `ai:cost` |
| GET | `/admin/ai/cache/stats` | `ai:read` |
| POST | `/admin/ai/cache/invalidate` | `ai:write` |
| POST | `/admin/ai/stream` | `ai:write` |

## Env

- `AI_STREAM_ENABLED` (default true)
- `AI_JOB_CONCURRENCY` (default 2)
- `AI_CACHE_ENABLED`, `AI_CACHE_TTL_SECONDS`, `AI_MAX_RETRIES` (from 10.1/10.2)

## Admin UI

- `/ai` — cache panel, cost-by-provider, links to jobs
- `/ai/jobs` — job list with status and progress

## Job types

- `gateway_complete` — single async gateway call
- `bulk_prompt` — many variable sets against one prompt
