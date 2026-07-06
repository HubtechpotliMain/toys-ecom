# Deployment Runbook

## Environments

| Environment | Web | Admin | API | Database |
|-------------|-----|-------|-----|----------|
| Local | :3000 | :3002 | :3001 | Docker PG |
| Staging | Vercel Preview | Vercel Preview | Railway | Railway PG |
| Production | Vercel | Vercel | Railway | Railway PG |

## Pre-Deployment Checklist

- [ ] All CI checks pass (lint, typecheck, test, build)
- [ ] Database migrations tested on staging
- [ ] Environment variables configured
- [ ] Cashfree/Shiprocket credentials set for target environment
- [ ] R2 bucket configured with CDN

## Deploy API (Railway)

```bash
# Build Docker image
docker build -f docker/Dockerfile.api -t toy-ecom-api .

# Railway CLI deploy
railway up
```

Required env vars: `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CASHFREE_*`, `SHIPROCKET_*`, `R2_*`, `RESEND_API_KEY`

## Deploy Web & Admin (Vercel)

```bash
# Web
cd apps/web && vercel --prod

# Admin
cd apps/admin && vercel --prod
```

Required env vars: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL`

## Database Migration (Production)

```bash
# 1. Backup database
railway run pg_dump $DATABASE_URL > backup.sql

# 2. Apply migrations
pnpm db:migrate

# 3. Verify
curl https://api.yourdomain.com/v1/health
```

## Rollback

1. Revert to previous Railway deployment via dashboard
2. Revert Vercel deployment via dashboard
3. If migration caused issues, restore from backup and deploy previous API version

## Health Checks

- API: `GET /v1/health` → `{ "status": "ok" }`
- Database: included in health check response
- Redis: included in health check response
