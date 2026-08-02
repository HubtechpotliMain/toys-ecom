# Admin Authentication

Hybrid tokens matching the customer web app.

## Tokens & cookies

| Artifact | Storage | Authority |
|---|---|---|
| Access JWT | `localStorage` (`admin_access_token`) + Zustand | Sent as `Authorization: Bearer` — **real auth** with Nest `AdminAuthGuard` |
| Refresh session | httpOnly `admin_refresh_token` cookie + `admin_sessions` row | Silent refresh / revocation — **real auth** |
| Presence hint | JS cookie `admin_presence` (TTL = session TTL, 8h) | **Not authentication.** Coarse Next.js middleware UX gate for local direct-API mode only |

Legacy cookie name `admin_session` is cleared on login/logout; do not treat it as proof of auth.

## Session lifecycle (enterprise)

1. **Healthy** — JWT valid; `AuthHealthBoundary` schedules a soft warn ~60s before `exp`.
2. **Stage 1 (non-blocking)** — `SessionExpiringBanner`: *Your session will expire soon. Stay signed in to continue working without interruption.* Stay Signed In → shared refresh mutex → *Refreshing session...* → *✓ Session extended* (auto-fade 1–2s). Sign Out confirms only if `unsavedWorkRegistry` reports dirty forms.
3. **Stage 2 (hard expiry)** — refresh fails / session revoked → `sessionManager.forceExpired()` cancels React Query, clears cache + tokens + presence cookie, toast, full-screen `SessionExpiredScreen`. No infinite skeletons.
4. **Re-login** — `/login?redirect=<path>&reason=session_expired` returns the employee to the last protected page.

Central modules: `lib/session-manager.ts`, `lib/api-client.ts` (refresh mutex), `components/auth/AuthHealthBoundary.tsx`.

React Query never retries `401` / `SESSION_EXPIRED`.

## Routes

- `/login`
- `/settings/security` — password + sessions
- `/admins`, `/roles` — RBAC management (Super Admin)

## Middleware

- Protected routes: admit if `admin_refresh_token` **or** `admin_presence` (local UX hint).
- `/login`: redirect to dashboard **only** when `admin_refresh_token` exists. Stale presence-only cookies are cleared so login is never bounced in a loop.

## Post-freeze roadmap: Product Wizard autosave

Out of scope for the session-expiry change. Future work:

- Autosave every 20–30 seconds
- Autosave on wizard step change
- Best-effort autosave before hard logout
- Enables toast copy: *Your work has been preserved.*
