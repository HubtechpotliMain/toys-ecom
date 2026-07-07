# packages/db — Migrations

## Workflow

```bash
# 1. Edit schema in src/schema/
# 2. Generate migration
pnpm db:generate

# 3. Review SQL in packages/db/drizzle/
# 4. Apply migration
pnpm db:migrate

# 5. Seed (development)
pnpm db:seed
```

## Rules

- Never edit a migration that has been applied to production
- Always review generated SQL before applying
- Test migration on staging before production
- Back up database before production migrations

## Location

- Migration SQL: `packages/db/drizzle/`
- Migration journal: `packages/db/drizzle/meta/`
- Config: `packages/db/drizzle.config.ts`

## Production

Railway runs `pnpm db:migrate` as part of deploy pipeline.

## Rollback

Drizzle does not support automatic rollback. Write a new migration to reverse changes.
