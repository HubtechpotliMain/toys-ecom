# Web Authentication

Hybrid token model: access JWT in memory (Zustand), refresh token in httpOnly cookie.

## Routes

- `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`
- `/account/security` — change password, active sessions

## API paths

- Profile: `/users/me`
- Auth: `/auth/*`
