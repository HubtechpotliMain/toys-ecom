# Admin Auth Module

## Purpose

Separate admin identity with JWT + session token validation and RBAC permissions on login.

## Public interfaces

- `POST /v1/admin/auth/login|logout|change-password`
- `GET /v1/admin/auth/me|sessions`
- `DELETE /v1/admin/auth/sessions/:id`

## Security

- Separate `JWT_ADMIN_SECRET`
- Admin session validated via `admin_sessions` on each request when refresh cookie present
- Login lockout mirrors customer auth

## Dependencies

- AuthModule (TokenService), RbacService
