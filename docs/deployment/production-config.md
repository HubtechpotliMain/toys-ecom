# Production configuration

The API refuses to start in production when a setting is left at a default that
is correct locally and wrong in production. Read this before the next deploy:
if any of the fatal items below is unset on Railway, **the deploy will fail at
boot**.

That is deliberate. Every setting here has a schema default, so leaving it unset
passes validation — the service starts, reports healthy, and misbehaves in a way
only visible from outside. Refusing to start is the louder, cheaper failure.

## Fatal — the API will not boot

| Variable | Why the default is dangerous |
|---|---|
| `REDIS_URL` | Defaults to `redis://localhost:6379`. A production process that cannot reach Redis serves cache from a per-process `Map`, rate-limits nothing across instances, and runs no background jobs — while `/v1/health/live` stays green, so nothing restarts it. |
| `CORS_ORIGINS` | Defaults to a localhost pair, so every real browser origin is rejected. |
| `API_URL` | Defaults to `http://localhost:3001`, and OAuth redirect URLs are built from it. |
| `CASHFREE_ENV` | Defaults to `sandbox`. With real Cashfree credentials configured, customer payments are charged against a gateway that never settles them. Only checked when `CASHFREE_APP_ID` is set. |

Plus the pre-existing secret checks, which have always been fatal and are not
covered by the override below: `JWT_ADMIN_SECRET` must be set, at least 32
characters, and different from `JWT_ACCESS_SECRET`.

### Emergency override

```
ALLOW_UNSAFE_PRODUCTION_CONFIG=true
```

Downgrades the four config failures above to a logged error and starts anyway.
It exists so a guard added to a running service cannot become an outage nobody
can clear without a code change. It does **not** bypass the secret checks. Every
boot logs exactly what is unsafe while it is set — remove it once the underlying
variable is fixed.

## Warnings — logged at boot, not fatal

| Variable | Consequence if unset |
|---|---|
| `CAPTCHA_PROVIDER` | `stub` accepts every CAPTCHA response. |
| `VIRUS_SCAN_PROVIDER` | `stub` scans no uploaded file. |
| `WEB_URL` (or `STOREFRONT_URL`) | CMS cache invalidation POSTs to `localhost`, so published content stays stale on the storefront. |

These are genuinely optional features, so a deploy is not blocked on them — but
a silently disabled security control should not pass unremarked either.

## Redis

`REDIS_URL` alone is sufficient. ioredis parses the scheme, user, password, host
and port out of the DSN, and it is the only Redis variable the code reads —
Railway's `REDISHOST`, `REDISPORT`, `REDISUSER`, `REDISPASSWORD` and
`REDIS_PASSWORD` appear nowhere in this repository. Setting them does nothing;
setting only them leaves `REDIS_URL` at its localhost default.

Use the private-network DSN on both the API and the worker service:

```
REDIS_URL=redis://default:<password>@redis.railway.internal:6379
```

Prefer it over the public URL. The boot probe has a 5s connect timeout, and an
external endpoint is exactly what makes that timeout fire.

The probe is a `SET`/`GET`/`DEL` round-trip rather than a `PING`, because a
quota-exhausted backend answers `PING` (a cheap, exempt command) while
rejecting every real command. A `PING`-only check would report such a Redis
healthy and let BullMQ start against a functionally dead backend.

### Recovering from a degraded start

A process that starts while Redis is unreachable no longer stays degraded
forever. It re-probes every 30s and, on success, swaps to the real backend,
resets the circuit breaker, and starts the queues — including workers that
registered while Redis was down. Watch for:

```
Redis reachable again — switched off the in-memory fallback.
BullMQ ready: role=..., 15 producer queues, ... deferred worker(s) started
```

Keys written while degraded are not migrated. They were never shared with any
other instance, cache re-populates on its own, and per-process rate-limit
counters would be wrong to carry over.

## Permissions

`RBAC_SYNC_PERMISSIONS` (default on) registers permission slugs that routes
enforce but `admin_permissions` does not list, so they can be granted at all. It
writes permission *definitions* only — never a role, never a grant. Adding a
catalog row can make a grant possible; it can never make one happen. Set it to
`false` to curate the catalog by hand.

Check the result at **Admins → Permission matrix**, which is generated from the
route decorators and the database rather than from any hardcoded list. It
distinguishes the three reasons a request is denied:

- **not granted** — a policy decision; grant it under Roles
- **not grantable** — no `admin_permissions` row, so nobody can grant it
- **undeclared route** — the route declares no permission and is denied to everyone

## Related

- [Worker service](./worker-service.md) — `QUEUE_ROLE`, worker split, and why
  the worker never runs migrations.
