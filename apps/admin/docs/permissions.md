# apps/admin — Permissions

## RBAC Model

Roles contain permissions. Admins are assigned roles. Permissions checked on every API mutation.

## Permission Format

```
{resource}:{action}
```

Examples: `catalog:read`, `catalog:write`, `orders:read`, `orders:update`, `settings:write`

## API Enforcement

```typescript
@Permissions('catalog:write')
@Post('products')
createProduct() { ... }
```

## Seed Roles

| Role | Permissions |
|------|-------------|
| Super Admin | All permissions |
| Catalog Manager | catalog:*, media:* |
| Operations | orders:*, shipping:*, inventory:* |
| Support | support:*, customers:read |
| Content | cms:*, seo:*, blogs:* |

## Frontend Handling

- Hide nav items for unauthorized sections (UX only)
- API enforces permissions server-side (security)
- 403 responses show "Access Denied" page

## Known Issue

Permission seed data may not align with all controller decorators. Fix in Phase 1/7.

See [apps/api/docs/authentication.md](../../api/docs/authentication.md).
