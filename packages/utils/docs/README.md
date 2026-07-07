# packages/utils — Utilities

**Purpose:** Pure utility functions shared across apps  
**Consumers:** `apps/web`, `apps/admin`, `apps/api`

---

## Responsibilities

- GST calculation (India tax rules)
- Currency formatting (INR)
- Slug generation
- Cryptographic helpers (token hashing)

---

## Public API

```typescript
import { calculateGST, formatINR, generateSlug } from '@repo/utils';
```

---

## Modules

| Module | Functions | Usage |
|--------|-----------|-------|
| `gst.ts` | `calculateGST`, `isInterState` | Checkout tax calculation |
| `currency.ts` | `formatINR`, `parsePaise` | Price display |
| `slug.ts` | `generateSlug`, `slugify` | URL slug generation |
| `crypto.ts` | `hashToken`, `generateToken` | Auth token handling |
| `order-number.ts` | `generateOrderNumber` | Order ID generation |

---

## Rules

- Pure functions only — no side effects
- No database or API calls
- Fully typed with strict TypeScript
- Unit tested (`gst.test.ts` exists)

---

## Best Practices

- One function per concern
- Document India-specific business rules (GST) in function JSDoc
- Test edge cases (zero amount, inter-state vs intra-state)

---

## Future Improvements

- PIN code validation
- Phone number formatting (India +91)
- Date formatting (IST timezone)

---

## Testing Strategy

- Vitest unit tests for all functions
- Property-based tests for GST edge cases (planned)

See [standards.md](standards.md).
