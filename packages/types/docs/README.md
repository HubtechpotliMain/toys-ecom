# packages/types — Shared Types

**Purpose:** Zod schemas and TypeScript types shared across all apps  
**Consumers:** `apps/web`, `apps/admin`, `apps/api`

---

## Responsibilities

- API request/response type definitions
- Form validation schemas (Zod)
- Domain enums and constants
- Single source of truth for data contracts

---

## Public API

```typescript
import { productSchema, type Product } from '@repo/types';
```

---

## Dependencies

- `zod` — schema validation

---

## Best Practices

- Define schema once; infer TypeScript type with `z.infer<typeof schema>`
- Mirror API DTOs — when API changes, update here first
- No runtime logic — types and schemas only
- Export from `src/index.ts`

---

## Structure

```
src/
  index.ts          # Re-exports
  catalog.ts        # Product, category, brand types
  commerce.ts       # Cart, order types
  auth.ts           # Auth types
  admin.ts          # Admin-specific types
  common.ts         # Pagination, API envelope
```

---

## Future Improvements

- Auto-generate from OpenAPI/Swagger (evaluate)
- `packages/ai` schemas for AI input/output

---

## Testing Strategy

- Schema validation unit tests for edge cases
- Contract tests against API responses (planned)

See [standards.md](standards.md).
