# Deployment Runbook

## Environments

| Environment | Web | Admin | API | Database |
|-------------|-----|-------|-----|----------|
| Local | :3000 | :3002 | :3001 | Docker PG |
| Development | Vercel / local | Vercel / local | Railway / local | Shared |
| Testing | CI | CI | CI services | Ephemeral |
| Staging | Vercel | Vercel | Railway | Railway PG |
| Production | Vercel | Vercel | Railway | Railway PG |
| Preview | Vercel PR | Vercel PR | shared staging API | staging |

Architecture: [ops-platform.md](../architecture/ops-platform.md)

## Pre-Deployment Checklist

- [ ] CI + quality gate pass
- [ ] Migrations tested on staging
- [ ] Env vars / secrets present (never commit secrets)
- [ ] Backup exists for production (`ops-backup` or manual)

## Automated deploy (required)

Never deploy manually for production. Use GitHub Actions:

| Action | Workflow |
|--------|----------|
| API | `.github/workflows/deploy-api.yml` (push to `main` or dispatch) |
| Web (storefront) | `.github/workflows/deploy-web.yml` |
| Admin panel | `.github/workflows/deploy-admin.yml` |
| Rollback | `.github/workflows/deploy-rollback.yml` |
| Backup | `.github/workflows/ops-backup.yml` |

### Required secrets

`RAILWAY_TOKEN`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` (web), `VERCEL_ADMIN_PROJECT_ID` (admin), `VERCEL_ADMIN_DEPLOY_HOOK_URL` (admin fallback), `OPS_API_URL`, `API_HEALTH_URL`, `DATABASE_URL` (backup job), `OPS_ALERT_WEBHOOK_URL`

## Local image build (debug only)

```bash
docker build -f docker/Dockerfile.api -t toy-ecom-api .
docker compose -f docker/docker-compose.prod.yml up --build
```

## Post-deploy verification

```bash
API_URL=https://api.example.com/v1 WEB_URL=https://example.com \
  node apps/api/scripts/ops/deploy-verify.mjs
```

## Health

- Aggregate: `GET /v1/ops/health`
- Liveness: `GET /v1/health`
- Metrics: `GET /v1/ops/metrics`

## Rollback (≤ 5 minutes)

1. Actions → **Deploy Rollback** → select environment/service
2. Confirm health
3. Open / resolve Ops incident if customer-impacting

See also: [disaster-recovery.md](./disaster-recovery.md)
