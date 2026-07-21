# Disaster Recovery Playbook

## Objectives

| Objective | Target |
|-----------|--------|
| RPO | ≤ 24 hours (daily DB backups); aim ≤ 1h with PITR when enabled |
| RTO | ≤ 1 hour for API + DB critical path |
| Rollback | ≤ 5 minutes via `deploy-rollback.yml` |

## Severity routing

| Severity | Examples | Action |
|----------|----------|--------|
| Critical | API down, DB unreachable, payment failure storm | Page on-call, open Ops incident, consider rollback |
| High | Redis down, search degraded, queue backlog | Mitigate, alert, track incident |
| Medium | Elevated latency, single region CDN issue | Monitor, ticket |
| Low | Non-critical dependency | Log |

## Database restore

1. Identify latest **verified** backup (`/ops` → Backups, or GH artifact `db-backup-*`).
2. Put API in maintenance (feature flag / Railway scale to 0 if needed).
3. Restore:

```bash
gunzip -c db-YYYYMMDD.sql.gz | psql "$DATABASE_URL"
# or
railway run -- psql $DATABASE_URL < restore.sql
```

4. Run `pnpm db:migrate` only if restoring to empty/new instance that needs schema alignment.
5. Verify: `node apps/api/scripts/ops/deploy-verify.mjs`
6. Resolve incident with root cause + post-mortem.

## Application rollback

```bash
# GitHub → Actions → Deploy Rollback → workflow_dispatch
# or Railway / Vercel previous deployment
```

Ops platform records rollback via `POST /ops/ci/deploy` with `status: rolled_back`.

## Media (R2)

- Prefer R2 versioning / lifecycle.
- Sync restore: `aws s3 sync` compatible tooling against R2 endpoint from last known good prefix.

## Validation cadence

| Test | Cadence |
|------|---------|
| Backup job success | Daily (CI) |
| Gzip integrity | Every backup |
| Restore dry-run | Weekly (staging) |
| Full failover drill | Quarterly |

## Contacts / channels

- Slack/webhook: `OPS_ALERT_WEBHOOK_URL`
- Admin: `/ops/incidents`
