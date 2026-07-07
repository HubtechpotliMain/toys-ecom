# Migrations

## Philosophy

- **0000** is immutable baseline from initial launch.
- All enterprise changes are **forward-only** migrations.
- Rollback SQL is maintained manually in `drizzle/down/` for emergencies.

## Applying

```bash
pnpm db:migrate
```

## Generating

After schema changes in `src/schema/`:

```bash
pnpm db:generate
```

Review generated SQL before committing. Add supplementary indexes/constraints in a follow-up migration (pattern: `0010_indexes.sql`).

## Rollback

Manual only — run the appropriate file from `drizzle/down/` against the target database. Not wired into Drizzle migrator.
