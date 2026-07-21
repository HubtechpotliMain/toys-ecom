# Production Readiness Checklist (Phase 20)

## Automation

- [ ] `ci.yml` green on main
- [ ] `quality-gate.yml` green (coverage hard thresholds)
- [ ] `deploy-api.yml` has `RAILWAY_TOKEN` + health verify
- [ ] `deploy-web.yml` has Vercel secrets
- [ ] `deploy-rollback.yml` tested on staging
- [ ] `ops-backup.yml` schedule enabled + `DATABASE_URL` secret

## Observability

- [ ] `SENTRY_DSN` set (API ± web)
- [ ] `OTEL_EXPORTER_OTLP_ENDPOINT` set (optional collector)
- [ ] Prometheus scrapes `GET /v1/ops/metrics`
- [ ] `OPS_ALERT_WEBHOOK_URL` configured
- [ ] `/v1/ops/health` returns healthy on prod

## Infrastructure

- [ ] Cloudflare CDN + SSL on storefront
- [ ] R2 bucket + CORS
- [ ] Redis memory policy / Upstash limits sized for 10k concurrency
- [ ] Railway / Vercel autoscaling limits reviewed
- [ ] Docker image HEALTHCHECK passing

## Data protection

- [ ] Daily DB backup verified
- [ ] Weekly restore dry-run on staging
- [ ] Secrets rotated (JWT, webhook, payment)
- [ ] Production env isolated from staging credentials

## Go-live

- [ ] Staging soak ≥ 24h
- [ ] Purchase journey E2E on staging
- [ ] Rollback drill completed ≤ 5 min
- [ ] On-call + incident runbook acknowledged
- [ ] Ops admin permissions seeded (`ops:read|write|manage`)
