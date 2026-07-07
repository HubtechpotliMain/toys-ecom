# Tests

Vitest suite in `database/tests/`.

```bash
pnpm --filter @repo/database test
```

| File | Coverage |
|------|----------|
| `constraints.test.ts` | Error helper utilities |
| `relations.test.ts` | Schema module exports |
| `soft-delete.test.ts` | `deleted_at` column presence |
| `migrate-seed.test.ts` | DB health check (requires `TEST_DATABASE_URL`) |

Integration tests are skipped when `TEST_DATABASE_URL` is unset.
