# Auth Module

## Purpose

Customer authentication: register, login, refresh, logout, OTP, password reset, email verification, sessions.

## Public interfaces

- `POST /v1/auth/register|login|refresh|logout`
- `POST /v1/auth/change-password` (authenticated)
- `GET /v1/auth/sessions`, `DELETE /v1/auth/sessions/:id`

## Security

- bcrypt cost 12
- Account lockout after 5 failures (15 min)
- Refresh token rotation + reuse detection
- httpOnly refresh cookie + Bearer access token (hybrid)
- Auth endpoints rate-limited to 10 req/min

## Performance

- Permission cache via Redis (`user:permissions:{id}`)
- Session list indexed by `user_id`

## Dependencies

- `@repo/database`, Redis, Resend (email queue)
