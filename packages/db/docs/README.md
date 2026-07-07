# packages/db — Deprecated Shim

> **Deprecated:** Use `@repo/database` (`database/` at repo root). This package re-exports `@repo/database` for backward compatibility during migration.

---

## Migration

```typescript
// Before
import { createDatabase, products } from '@repo/db';

// After
import { createDatabase, products } from '@repo/database';
```

Scripts (`pnpm db:generate`, `db:migrate`, `db:seed`) now target `@repo/database`.

---

## Public API

Re-exports everything from `@repo/database`:

```typescript
import { createDatabase, products, orders } from '@repo/db'; // still works
import { products } from '@repo/db/schema';
```

---

## Related Docs

- [database/docs/README.md](../../../database/docs/README.md) — source of truth
- [docs/database/schema.md](../../../docs/database/schema.md)
