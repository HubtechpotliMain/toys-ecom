# apps/api — Authentication

## Hybrid token model

| Token | TTL | Client storage |
|-------|-----|----------------|
| Access JWT | 15 minutes | In-memory (web/admin) or `Authorization: Bearer` |
| Refresh token | 7 days (30 days with remember me) | httpOnly `Secure` `SameSite=Lax` cookie |

JSON responses still include `accessToken` and `refreshToken` for mobile/API clients.

Admin cookies: `admin_refresh_token`, CSRF: `csrf_token`.

## Customer auth

### Endpoints

- `POST /v1/auth/register`
- `POST /v1/auth/login` — rate limited; sets refresh cookie
- `POST /v1/auth/refresh` — rotation + reuse detection
- `POST /v1/auth/logout`
- `POST /v1/auth/change-password` — authenticated
- `POST /v1/auth/forgot-password` / `reset-password`
- `POST /v1/auth/verify-email`
- `GET /v1/auth/sessions` / `DELETE /v1/auth/sessions/:id`

### Guards

- `JwtAuthGuard` — Bearer or optional via `@OptionalAuth()` on public routes
- `CsrfGuard` — cookie-authenticated mutating requests
- `CustomerPermissionsGuard` — `@RequireCustomerPermissions()` (Redis cache)

### Security

- Account lockout after 5 failed attempts (15 min)
- Refresh token reuse revokes all sessions
- bcrypt cost 12
- Device history + suspicious login email job

## Admin auth

### Endpoints

- `POST /v1/admin/auth/login`
- `POST /v1/admin/auth/logout`
- `GET /v1/admin/auth/me` — profile + permissions
- `POST /v1/admin/auth/change-password`
- `GET /v1/admin/auth/sessions` / `DELETE /v1/admin/auth/sessions/:id`

### Guards

- `AdminAuthGuard` — validates JWT and `admin_sessions` when refresh cookie present
- `PermissionsGuard` — `rbac:read` style permissions; `super_admin` bypass

## RBAC admin APIs

Under `/v1/admin/rbac/*` — roles, permissions, admins, role-permissions.

## Rate limiting

- Global throttling via `@nestjs/throttler`
- Auth endpoints: 10 req/min per route class

See module docs under `src/modules/auth/docs/`, `admin-auth/docs/`, `rbac/docs/`, `session/docs/`.
