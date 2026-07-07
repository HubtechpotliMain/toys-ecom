# Admin Authentication

Hybrid tokens matching the customer web app. Middleware gates on `admin_refresh_token` or `admin_session` cookie.

## Routes

- `/login`
- `/settings/security` — password + sessions
- `/admins`, `/roles` — RBAC management (Super Admin)
