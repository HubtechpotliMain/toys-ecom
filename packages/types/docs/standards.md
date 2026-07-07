# packages/types — Standards

## Naming

| Type | Convention | Example |
|------|------------|---------|
| Zod schema | camelCase + `Schema` suffix | `productSchema` |
| Inferred type | PascalCase | `Product` |
| Enum | PascalCase | `OrderStatus` |
| API response | `{Entity}Response` | `ProductListResponse` |
| API request | `{Action}{Entity}Request` | `CreateProductRequest` |

## Schema Rules

- Use `.strict()` on object schemas where possible
- Define optional fields explicitly with `.optional()`
- Use `z.enum()` for fixed value sets
- Coerce types at boundaries: `z.coerce.number()` for query params

## Sync with API

When API DTO changes:

1. Update schema in `packages/types`
2. Update API DTO in `apps/api`
3. Update consuming forms in web/admin

Types package is the contract — change it first.

See [Engineering Standards](../../../docs/engineering/standards.md).
