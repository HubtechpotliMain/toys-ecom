# Web E2E

## Suites

| Suite | File | Tag | Notes |
|-------|------|-----|--------|
| Purchase journey | `purchase-journey.spec.ts` | — | Core checkout path |
| Accessibility | `a11y.spec.ts` | `@a11y` | axe-core WCAG 2 A/AA |
| Visual | `visual.spec.ts` | `@visual` | Playwright screenshots |

## Visual baselines

Baselines live next to the spec (Playwright default):

`e2e/visual.spec.ts-snapshots/`

Generate / refresh against a running storefront:

```bash
# Local
pnpm --filter @repo/web dev   # port 3000
pnpm --filter @repo/web test:e2e:update-snapshots

# Staging
WEB_URL=https://your-staging.example pnpm --filter @repo/web test:e2e:update-snapshots
```

Commit the PNG files. CI fails when `maxDiffPixelRatio` (0.05) is exceeded.

## CI secrets

| Secret | Purpose |
|--------|---------|
| `WEB_URL` | Staging storefront — enables sharded E2E, a11y, visual, LHCI, ZAP |
| `ADMIN_URL` | Staging admin — enables admin Playwright |
| `ADMIN_E2E_EMAIL` / `ADMIN_E2E_PASSWORD` | Authenticated admin flows |
| `QUALITY_API_URL` | e.g. `https://api.example.com/v1` — ingest gate / LHCI / a11y |

## Sharding

```bash
pnpm --filter @repo/web exec playwright test --shard=1/4
```
