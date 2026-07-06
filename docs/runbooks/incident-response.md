# Incident Response Runbook

## Severity Levels

| Level | Description | Response Time |
|-------|-------------|---------------|
| P1 | Site down, payments failing | 15 minutes |
| P2 | Degraded performance, partial outage | 1 hour |
| P3 | Non-critical bug, workaround exists | 24 hours |

## Common Incidents

### API Unreachable

1. Check Railway service status
2. Check health endpoint: `curl https://api.domain/v1/health`
3. Review Railway logs for crash/errors
4. Rollback to previous deployment if recent deploy caused issue

### Payment Failures

1. Check Cashfree dashboard for service status
2. Review `payment_logs` table for error patterns
3. Verify webhook endpoint is reachable: `POST /v1/webhooks/cashfree`
4. Check `CASHFREE_WEBHOOK_SECRET` matches dashboard config

### Database Connection Issues

1. Check Railway PostgreSQL status
2. Verify `DATABASE_URL` is correct
3. Check connection pool limits (max 10 per API instance)
4. Restart API service if connections exhausted

### Search Not Working

1. Check Meilisearch health: `curl http://meilisearch:7700/health`
2. Verify `MEILISEARCH_API_KEY`
3. Re-index products via admin panel or API

### High Error Rate (Sentry)

1. Check Sentry dashboard for error grouping
2. Identify affected endpoint/module
3. Rollback if caused by recent deployment
4. Hotfix and deploy

## Escalation

1. On-call engineer investigates (15 min)
2. If unresolved, escalate to senior engineer
3. P1 incidents: notify stakeholders within 30 minutes

## Post-Incident

1. Write incident report within 48 hours
2. Log in `audit_logs` if admin action caused issue
3. Create follow-up tasks for permanent fix
