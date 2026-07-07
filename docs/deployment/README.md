# Deployment Documentation

Operational runbooks for deploying and maintaining Khilona Junction in production.

---

## Runbooks

| Runbook | Description |
|---------|-------------|
| [Deployment Guide](../runbooks/deployment.md) | Vercel (web/admin) + Railway (API) deployment procedures |
| [Incident Response](../runbooks/incident-response.md) | Production incident playbook |

---

## Infrastructure Summary

| Component | Provider | Environment |
|-----------|----------|-------------|
| Customer storefront (`apps/web`) | Vercel | Production + Preview |
| Admin panel (`apps/admin`) | Vercel | Production + Preview |
| REST API (`apps/api`) | Railway | Production + Staging |
| PostgreSQL | Railway | Production + Staging |
| Redis | Railway | Production + Staging |
| Meilisearch | Railway | Production + Staging |
| Media / CDN | Cloudflare R2 + CDN | Production |
| DNS / WAF | Cloudflare | Production |

---

## CI/CD

GitHub Actions workflows in `.github/workflows/`:

- Lint, typecheck, test, build on pull request
- Deploy web/admin to Vercel on merge to main
- Deploy API to Railway on merge to main

See [Technical Architecture § CI/CD](../architecture/technical-architecture.md) for full pipeline design.

---

## Related

- [Technical Architecture](../architecture/technical-architecture.md)
- [Engineering Standards — Release Checklist](../engineering/standards.md#release-checklist)
