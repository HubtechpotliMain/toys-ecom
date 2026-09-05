# Mobile — Environment & Configuration

Everything the app reads is public by construction. The bundle is extractable from any installed app, so no server secret may ever be referenced from `apps/mobile`. CI enforces this with a grep (`.github/workflows/mobile-ci.yml`).

## Classification

| Class | Names | Where set | App may read? |
|---|---|---|---|
| **Public mobile config** | `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WEB_URL`, `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_R2_HOSTNAME`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `APP_ENV`, `APP_BUILD_NUMBER` | `apps/mobile/.env` (local), `eas.json` build profiles, EAS environment variables | **Yes** — surfaced through `app.config.ts → extra` and read by `src/core/config/env.ts` |
| **Build-time config** | `EAS_PROJECT_ID`, `GOOGLE_IOS_URL_SCHEME`, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`, `EXPO_TOKEN`, Apple/Google signing material | EAS Secrets / GitHub repository secrets | No (consumed by config plugins and CI only) |
| **Server config** (API) | `MOBILE_MIN_SUPPORTED_BUILD`, `MOBILE_LATEST_BUILD`, `MOBILE_ANDROID_STORE_URL`, `MOBILE_IOS_STORE_URL`, `OAUTH_GOOGLE_IOS_CLIENT_ID`, `OAUTH_GOOGLE_ANDROID_CLIENT_ID`, `OAUTH_APPLE_BUNDLE_ID`, plus all existing API config | Railway | No — exposed indirectly via `GET /settings/public` (`mobile` block) |
| **Server secret** | `CASHFREE_*`, `JWT_*`, `DATABASE_URL`, `REDIS_URL`, `R2_*` credentials, `RESEND_API_KEY`, `OAUTH_*_CLIENT_SECRET`, … | Railway | **Never** |

## Environments

| | development | staging | production |
|---|---|---|---|
| `APP_ENV` | `development` | `staging` | `production` |
| Bundle / package id | `com.khilonajunction.app.dev` | `com.khilonajunction.app.staging` | `com.khilonajunction.app` |
| App name | Khilona (Dev) | Khilona (Staging) | Khilona Junction |
| API | local or staging | `https://staging-api.khilonajunction.com/v1` (to be confirmed — see below) | `https://api.khilonajunction.com/v1` |
| Cashfree | API's `CASHFREE_ENV` (sandbox) | sandbox | production |
| EAS channel | `development` | `staging` | `production` |
| Sentry | disabled | enabled | enabled (20 % traces) |

All three ids can be installed side by side on one device.

> **Staging does not exist yet.** `deploy-api.yml` accepts a `staging` environment input, but no staging API host, staging database or Cashfree-sandbox deployment is configured in the repository, and `staging-api.khilonajunction.com` in `eas.json` is a placeholder that does not resolve. The `development` and `preview` build profiles therefore point at a host that will fail to connect — **they never fall back to production**. Before the first test build you must either (a) deploy a second API instance with `CASHFREE_ENV=sandbox`, its own database and Redis, and put its URL in `eas.json`, or (b) for a local device test set `EXPO_PUBLIC_API_URL=http://<lan-ip>:3001/v1` against a locally running API with sandbox keys. Do not point a test build at `api.khilonajunction.com`: real orders, real inventory reservations and real Cashfree production sessions would be created.

## Server-side settings that affect the app

| API variable | Effect |
|---|---|
| `MOBILE_MIN_SUPPORTED_BUILD` | Builds below this number see the forced-update screen (`UpdateGate`). `0` disables the gate. |
| `MOBILE_LATEST_BUILD` | Informational; reserved for an "update available" prompt. |
| `MOBILE_ANDROID_STORE_URL` / `MOBILE_IOS_STORE_URL` | Buttons on the forced-update screen. |
| `OAUTH_GOOGLE_IOS_CLIENT_ID`, `OAUTH_GOOGLE_ANDROID_CLIENT_ID` (and the existing `OAUTH_GOOGLE_CLIENT_ID`) | Accepted `aud` values for Google ID tokens posted to `POST /auth/oauth/google/native`. Empty ⇒ native Google sign-in is disabled. |
| `OAUTH_APPLE_BUNDLE_ID` (and the existing `OAUTH_APPLE_CLIENT_ID`) | Accepted `aud` for Sign in with Apple ID tokens. Empty ⇒ disabled. |

## Headers the app sends

| Header | Value | Purpose | Security input? |
|---|---|---|---|
| `Authorization` | `Bearer <access JWT>` | authentication | yes (verified by `JwtAuthGuard`) |
| `X-Auth-Transport` | `bearer` (token-issuing calls only) | asks the API not to set cookies for this session | no — can only *reduce* what is granted |
| `X-Client-Platform` | `ios` / `android` | attribution (orders.channel, search source, analytics, session list) | no |
| `X-App-Version` | `1.0.0+1` | session list, support | no |
| `X-Device-Id` | install id | session list, push token de-duplication | no |
| `X-Guest-Id` | `guest_<uuid v4>` | anonymous cart/wishlist identity | scoped to that guest's own cart |

Cookies are never sent (`credentials: 'omit'`) and, for bearer sessions, never set by the API.
