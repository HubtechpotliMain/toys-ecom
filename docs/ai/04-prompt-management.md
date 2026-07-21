# Document 010 — Phase 10.2 Prompt Management

**Version:** 1.0 · July 20, 2026

## Workflow

```
draft → testing → production → archived
                    ↑ rollback (from archived/testing/draft)
```

## Features

| Feature | API | Admin |
|---------|-----|-------|
| Prompt library | `GET/POST /admin/ai/prompts` | `/ai/prompts` |
| Version CRUD | `POST/PATCH .../versions` | Detail editor |
| Variables | Auto-extracted from `{{var}}` | Shown on detail |
| Test | `POST .../versions/:id/test` | Test panel (Gateway, skip cache) |
| Promote | `POST .../promote` `{ to }` | Testing / Production buttons |
| Rollback | `POST .../rollback` | Rollback button |
| Compare | `POST .../versions/compare` | Compare panel |
| Response cache | Redis `ai:resp:{hash}` | Production only, `AI_CACHE_TTL_SECONDS` |

## Env

- `AI_CACHE_ENABLED` (default true)
- `AI_CACHE_TTL_SECONDS` (default 3600)

## Permissions

- `ai:prompt` — create/edit/promote/rollback
- `ai:write` — run tests
