# Document 020 — Enterprise Production, DevOps & Platform Operations

## Philosophy

Infrastructure is reproducible. Deployments are automated. Failures are detectable.
Recovery is automated when possible. Every deployment is reversible.

The Ops platform is **independent** of Products, Orders, AI, CMS, Search, Marketing,
Analytics, Security, Quality, and CX — while supporting all of them via shared infra.

## Target SLOs

| Metric | Target |
|--------|--------|
| Availability | 99.9% |
| Concurrent users | 10,000 |
| Rollback | ≤ 5 minutes |
| RPO (database) | ≤ 24h (daily backups) · ≤ 1h critical (optional PITR) |
| RTO | ≤ 1 hour for critical path restore |

## Architecture

```
GitHub → GitHub Actions → Build / Test / Scan
       → Container Build (API) → Artifact / Registry
       → Deploy (Railway API · Vercel Web/Admin)
       → Verify (/ops/health · smoke)
       → Monitor (Sentry · OTel · Prometheus text · Ops alerts)
       → Backup / DR · Incident management
```

### Runtime topology

```
Customers → Cloudflare CDN → Next.js (Vercel web + admin)
                           → API (Railway) → PostgreSQL
                                          → Redis / Upstash
                                          → Meilisearch
                                          → R2 / queues / AI providers
```

## Environments

| Slug | Tier | Notes |
|------|------|--------|
| local | local | Docker Compose |
| development | nonprod | Shared or personal |
| testing | nonprod | CI / integration |
| staging | nonprod | Production-like; E2E / ZAP / LHCI |
| production | prod | Blue-green / rolling / canary ready |
| preview | ephemeral | Vercel PR previews |

## CI/CD

| Workflow | Role |
|----------|------|
| `ci.yml` | Lint, typecheck, unit, build, integration |
| `quality-gate.yml` | Coverage, E2E shards, a11y, LHCI, Trivy, ZAP |
| `security-owasp.yml` | Security regression |
| `deploy-api.yml` | Build image → Railway → verify → record deployment |
| `deploy-web.yml` | Vercel web (+ admin path) |
| `deploy-rollback.yml` | Manual / automated rollback within minutes |
| `ops-backup.yml` | Scheduled DB + config backup + verification |

## Monitoring stack

| Layer | Tool |
|-------|------|
| Errors | Sentry (`SENTRY_DSN`) |
| Traces | OpenTelemetry → OTLP (`OTEL_EXPORTER_OTLP_ENDPOINT`) |
| Metrics | `GET /v1/ops/metrics` Prometheus text + Ops dashboard |
| Health | `GET /v1/ops/health` aggregate + `/v1/health` |
| Alerts | Ops alert engine + Slack/webhook |

## Backups

- Database: `pg_dump` → R2 / artifact store (daily/weekly/monthly)
- Media: R2 versioning / sync script
- Config: encrypted env snapshot metadata (never raw secrets in git)
- Verification: restore dry-run in CI weekly

## Admin surface

`/ops` · Deployments · Health · Backups · Incidents · Alerts · Infrastructure

## API

| Route | Auth |
|-------|------|
| `GET /ops/health` | Public |
| `GET /ops/metrics` | Public (scrape) |
| `POST /ops/ci/deploy` | Public CI |
| `POST /ops/ci/backup` | Public CI |
| `POST /ops/ci/alert` | Public CI |
| `/admin/ops/*` | Admin + `ops:read\|write\|manage` |

## Phased roadmap

1. **20.1** Foundation — Docker, compose, env docs, schema
2. **20.2** CI/CD — automated deploy + rollback
3. **20.3** Observability — Sentry, OTel, health aggregator, Prometheus
4. **20.4** Scaling — CDN, Redis, cache warm, Railway/Vercel notes
5. **20.5** Backup & DR — jobs, scripts, runbooks
6. **20.6** Production readiness — incidents, checklists, hardening
