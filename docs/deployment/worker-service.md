# Running the API and workers as separate Railway services

## Why

Every API instance is also a BullMQ worker. Ten-plus workers are registered in
the same process that serves customer traffic, and one of them is media
processing — roughly eight `sharp` encodes per uploaded image, including AVIF,
which is seconds of pegged CPU on the event loop that is meant to be answering
product requests. A bulk upload of fifty images stalls the storefront.

Splitting them is also the prerequisite for ever running more than one API
instance: today a second replica would duplicate every scheduled job.

## How it works

`QUEUE_ROLE` decides what a process does. Producers are always created for every
declared queue regardless of role, so enqueueing is never lost — only consumption
moves.

| `QUEUE_ROLE` | Serves HTTP | Runs workers | Use for |
| --- | --- | --- | --- |
| `all` (default) | yes | yes | single-service deployment; unchanged behaviour |
| `api` | yes | **no** | the customer-facing service |
| `worker` | yes (health only) | yes | the dedicated worker service |

`QUEUE_MODE` narrows *which* queues a worker consumes (`all`, the default, or
`critical` for email + search-sync + AI only). `QUEUE_CONCURRENCY` overrides
per-queue concurrency, which matters on a worker service where you want more
parallelism than the conservative in-API default.

## Setup

Two Railway services from the same repository and the same build.

### 1. API service

Uses `railway.json`. Set:

```
QUEUE_ROLE=api
```

Everything else stays as it is. This service still enqueues jobs; it simply
stops consuming them. Migrations run here, in its start command.

### 2. Worker service

Create a second service on the same repo, pointed at `railway.worker.json`
(Railway → Settings → Config-as-code path). Set:

```
QUEUE_ROLE=worker
QUEUE_MODE=all
QUEUE_CONCURRENCY=4
```

Give it the same `DATABASE_URL`, `REDIS_URL`, `R2_*`, `RESEND_API_KEY` and
Meilisearch variables as the API — it does the same work, just off the request
path.

**Its start command deliberately omits the migration step.** Both services boot
from the same image; running migrations from two processes at once is a race
whose failure mode is a half-applied schema. The API service owns migrations.

The worker still listens on HTTP so Railway's healthcheck has something to hit;
it just receives no public traffic.

### 3. Verify

After both are up, the worker's logs should show:

```
BullMQ ready: role=worker, 15 producer queues, 15 worker queue(s)
```

and the API's:

```
BullMQ ready: role=api, 15 producer queues, no workers (api role)
```

If the API still reports worker queues, `QUEUE_ROLE` did not reach it.

## Rollback

Set `QUEUE_ROLE=all` on the API service and scale the worker to zero. No code
change and no data migration — the queues and their contents are untouched, so
in-flight jobs are simply picked up by whichever process is consuming.

## What to watch after the split

- **Queue depth.** If jobs accumulate, raise `QUEUE_CONCURRENCY` before adding
  another worker instance.
- **API event-loop lag.** This is the number the split exists to improve; it
  should fall once `sharp` is no longer running alongside request handling.
- **Failed jobs.** Jobs now retry three times with exponential backoff and log
  loudly on final failure, so a rise here is a real regression, not noise.
