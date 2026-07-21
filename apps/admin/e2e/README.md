# Admin E2E

Playwright project for admin login + catalog workflows.

```bash
# Against local admin (starts webServer unless already running)
pnpm --filter @toy-ecom/admin test:e2e

# Against staging
ADMIN_URL=https://admin-staging.example \
ADMIN_E2E_EMAIL=admin@example.com \
ADMIN_E2E_PASSWORD=secret \
pnpm --filter @toy-ecom/admin test:e2e
```

CI runs when repository secret `ADMIN_URL` is set.
