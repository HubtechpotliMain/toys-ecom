# Khilona Junction — Engineering Standards

**Document:** Engineering Standards (Deliverable 9)  
**Version:** 1.0  
**Last updated:** July 6, 2026

Enterprise coding standards for all Khilona Junction development.

---

## Core Principles

1. **Documentation before implementation** — no feature without approved docs
2. **Never duplicate business logic** — shared packages, single source of truth
3. **Strict TypeScript** — no `any` without documented exception
4. **Validate everywhere** — client (Zod) and server (class-validator + Zod)
5. **No secrets in frontend** — env vars server-side only
6. **Background jobs for heavy work** — email, search index, AI, image processing

---

## Naming Conventions

### Files

| Type | Convention | Example |
|------|------------|---------|
| React component | PascalCase.tsx | `ProductCard.tsx` |
| Hook | camelCase with `use` prefix | `useCart.ts` |
| Utility | camelCase.ts | `formatCurrency.ts` |
| NestJS module | kebab-case folder | `catalog/` |
| NestJS files | dot suffix | `catalog.controller.ts`, `catalog.service.ts` |
| Test files | `.test.ts` or `.spec.ts` | `gst.test.ts`, `storefront.spec.ts` |
| Drizzle schema | camelCase file, snake_case table | `catalog.ts` → `products` table |

### Code

| Type | Convention | Example |
|------|------------|---------|
| Variables, functions | camelCase | `getProductBySlug` |
| Constants | UPPER_SNAKE_CASE | `MAX_CART_ITEMS` |
| Types, interfaces | PascalCase | `ProductResponse` |
| Enums | PascalCase | `OrderStatus.Pending` |
| Database columns | snake_case | `created_at` |
| API routes | kebab-case | `/v1/admin/product-images` |
| CSS variables | kebab-case with prefix | `--kj-primary` |

### React Components

- PascalCase: `ProductCard`, `CheckoutForm`
- One component per file (except tightly coupled sub-components)
- Props interface: `ProductCardProps`

---

## Folder Structure Rules

### Next.js Apps (`apps/web`, `apps/admin`)

```
app/
  (route-group)/
    page.tsx              # Route page (Server Component default)
    layout.tsx            # Route layout
    loading.tsx           # Suspense fallback
    error.tsx             # Error boundary
components/
  {domain}/               # Domain-grouped components
    ProductCard.tsx
hooks/                    # Custom hooks
lib/                      # App-specific utilities, API client
docs/                     # Local documentation
```

### NestJS API (`apps/api`)

```
src/
  modules/
    {feature}/
      {feature}.module.ts
      {feature}.controller.ts
      {feature}.service.ts
      {feature}.repository.ts   # If data access
      dto/                      # Request/response DTOs
  common/
    guards/
    interceptors/
    decorators/
    filters/
  config/
  docs/
```

---

## TypeScript Standards

- `strict: true` in all tsconfig files
- No `any` — use `unknown` and narrow
- Prefer `interface` for object shapes; `type` for unions/intersections
- Use `satisfies` for config objects
- Export types from `packages/types`; don't duplicate
- Use `as const` for literal unions

```typescript
// Good
const statuses = ['pending', 'confirmed', 'shipped'] as const;
type OrderStatus = (typeof statuses)[number];

// Bad
const status: any = req.body.status;
```

---

## React & Next.js Standards

### Server vs Client Components

- **Default:** Server Component
- **Client Component** (`'use client'`) only when needed: event handlers, hooks, browser APIs
- Fetch data in Server Components; pass as props to Client Components
- No `useEffect` for data fetching

### Data Fetching

- Server Components: direct `fetch` to API with cache tags
- Client Components: TanStack React Query with stale-while-revalidate
- Mutations: optimistic updates where UX benefits (cart, wishlist)

### Performance

- `next/image` for all images with explicit `width`, `height`, `sizes`
- `next/font` for font loading
- Dynamic imports for heavy client components
- Route-level `loading.tsx` skeletons

---

## NestJS Standards

### Module Pattern

```
Controller → Service → Repository → Database
```

- Controllers: HTTP handling only; no business logic
- Services: business logic, orchestration
- Repositories: data access queries (Drizzle)
- DTOs: class-validator decorators for request validation

### Guards & Decorators

- `@UseGuards(JwtAuthGuard)` on protected routes
- `@Permissions('catalog:write')` on admin mutations
- `@Public()` for unauthenticated endpoints
- `@CurrentUser()` to inject authenticated user

### Error Handling

- Throw NestJS HTTP exceptions (`NotFoundException`, `BadRequestException`)
- Global exception filter formats consistent error response
- Never expose stack traces in production

---

## API Design Standards

### REST Conventions

| Method | Usage |
|--------|-------|
| GET | Read (list or single) |
| POST | Create |
| PATCH | Partial update |
| PUT | Full replace (avoid; prefer PATCH) |
| DELETE | Remove |

### URL Structure

```
/v1/products                    # Public catalog
/v1/admin/products              # Admin CRUD
/v1/cart/items                  # User cart
/v1/orders/{id}                 # Single resource
```

### Response Envelope

```json
{
  "success": true,
  "data": { },
  "meta": { "cursor": "...", "hasMore": true }
}
```

### Error Response

```json
{
  "success": false,
  "error": {
    "code": "PRODUCT_NOT_FOUND",
    "message": "Product not found",
    "statusCode": 404
  }
}
```

### Pagination

Cursor-based for lists:

```
GET /v1/products?cursor=abc&limit=20
```

### Versioning

URL prefix `/v1`. Breaking changes require `/v2`.

### Documentation

Every endpoint documented in Swagger (`@ApiOperation`, `@ApiResponse`).

---

## Validation Rules

| Layer | Tool | When |
|-------|------|------|
| Client forms | Zod + react-hook-form | Before submit |
| Shared contracts | Zod in `packages/types` | Both sides |
| API input | class-validator DTOs | Controller boundary |
| Environment | Zod in `env.schema.ts` | App startup |

Never trust client validation alone.

---

## Logging Standards

### Format

Structured JSON in production:

```json
{
  "level": "info",
  "message": "Order created",
  "orderId": "ord_123",
  "userId": "usr_456",
  "timestamp": "2026-07-06T12:00:00Z"
}
```

### Levels

| Level | Usage |
|-------|-------|
| error | Unhandled exceptions, failed payments |
| warn | Deprecated API usage, retry attempts |
| info | Business events (order placed, user registered) |
| debug | Development only; query details |

### Rules

- Never log passwords, tokens, or PII
- Include correlation ID per request
- Log admin mutations to audit table

---

## Security Practices

- [ ] JWT secrets rotated periodically
- [ ] bcrypt for password hashing (cost factor 12)
- [ ] Rate limiting on auth endpoints
- [ ] Helmet.js security headers
- [ ] CORS restricted to known origins
- [ ] Input sanitization on all user content
- [ ] Presigned URLs with short TTL for uploads
- [ ] SQL injection prevented via Drizzle parameterized queries
- [ ] `pnpm audit` in CI pipeline
- [ ] No secrets in git (`.env` in `.gitignore`)
- [ ] Admin actions logged in audit table
- [ ] RBAC enforced on all admin routes

---

## Performance Guidelines

| Budget | Target |
|--------|--------|
| Homepage JS bundle | < 150KB gzipped |
| PDP JS bundle | < 120KB gzipped |
| API p95 response | < 300ms |
| DB query p95 | < 50ms |
| Search response | < 100ms |

- N+1 query prevention: use joins or batch loading
- Redis cache for hot paths (category tree, settings)
- ISR for catalog pages
- Image optimization mandatory

---

## Accessibility Standards

- WCAG 2.2 AA compliance
- Semantic HTML elements
- Keyboard navigation for all interactive elements
- Focus management in modals and drawers
- `aria-label` on icon-only buttons
- Color contrast per [Design Language](../design/design-language.md)
- Lighthouse Accessibility: 100

---

## Testing Strategy

### Pyramid

| Layer | Tool | Coverage Target |
|-------|------|-----------------|
| Unit | Vitest | Utils, services, pure functions |
| Integration | Vitest + test DB | API endpoints, repositories |
| E2E | Playwright | Critical user flows |
| Load | k6 or Artillery | 10K concurrent (pre-launch) |

### Critical E2E Flows

1. Browse → PDP → add to cart → checkout → payment
2. Admin login → create product → verify on storefront
3. Customer register → order → track shipment

### Rules

- Tests must pass in CI before merge
- No flaky tests — fix or quarantine with issue
- Test data isolated per test run

---

## Git Workflow

### Branch Strategy

Trunk-based development:

- `main` — production-ready, always deployable
- `feature/{ticket}-{description}` — short-lived feature branches
- `fix/{ticket}-{description}` — bug fixes

### Commit Messages

[Conventional Commits](https://www.conventionalcommits.org/):

```
feat(catalog): add product variant image upload
fix(checkout): resolve GST calculation for inter-state orders
docs(ai): add AI gateway architecture
chore(deps): update drizzle-orm to 0.38.3
```

Types: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`, `perf`, `ci`

---

## Pull Request Checklist

- [ ] Documentation updated (if architecture or API changed)
- [ ] Types updated in `packages/types`
- [ ] Swagger docs updated (if API changed)
- [ ] Tests added or updated
- [ ] No `console.log` left in production code
- [ ] No secrets or `.env` values committed
- [ ] Lint and typecheck pass
- [ ] Tested locally with Docker services running
- [ ] Performance impact considered
- [ ] Accessibility checked for UI changes

---

## Code Review Checklist

- [ ] Business logic in service layer, not controller
- [ ] No duplicated logic (check packages first)
- [ ] Error handling appropriate and consistent
- [ ] Validation on both client and server
- [ ] SQL queries efficient (no N+1)
- [ ] Security: auth guards, input sanitization
- [ ] Naming follows conventions
- [ ] No over-engineering or premature abstraction

---

## Release Checklist

- [ ] All CI checks green on `main`
- [ ] Database migrations tested on staging
- [ ] Environment variables updated in Railway/Vercel
- [ ] Feature flags configured (if applicable)
- [ ] Sentry release tagged
- [ ] Deployment runbook followed
- [ ] Smoke test on production (homepage, PDP, checkout)
- [ ] Rollback plan confirmed
- [ ] Stakeholders notified

---

## Related Documents

- [Enterprise Constitution](../001-enterprise-constitution.md)
- [Project Structure](project-structure.md)
- [Technical Architecture](../architecture/technical-architecture.md)
- [Design Language](../design/design-language.md)
