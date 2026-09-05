# Khilona Junction — Mobile Architecture (Phase 1)

**Status:** Approved design, now implemented in Phase 2 (`apps/mobile`, backend additions, migration 0076). Where the implementation deviates from this document it is recorded in `07-mobile-production-readiness.md` §3.
**Date:** 2026-09-05
**Depends on:** `docs/mobile/00-mobile-architecture-audit.md` (Phase 0, approved).
**Approved inputs:** pnpm/Turbo monorepo, `apps/mobile`, same repo, NestJS + PostgreSQL/Drizzle as sole source of truth, React Native + Expo, Expo Router, TanStack Query, Zustand (minimal), expo-secure-store, expo-image, virtualized lists, native Cashfree, Sentry-class crash monitoring, Expo push, Universal/App Links, DAM image variants, mobile OAuth where required.

Every path, endpoint, table and column named below was verified in the repository on the date above. Where a fact could not be verified from the repo (store accounts, live Railway settings, production data coverage) it is listed under *Assumptions* in §20.

---

## 1. System architecture

```
┌──────────────────────────┐        ┌──────────────────────────┐
│ Storefront web (Next.js) │        │ Mobile app (Expo/RN)     │
│ Vercel                   │        │ iOS + Android            │
│ browser ⇄ Next server    │        │                          │
│  • HttpOnly cookies live │        │  • tokens in Keychain/   │
│    on the WEB origin     │        │    Keystore (SecureStore)│
│  • /api/proxy turns      │        │  • Authorization: Bearer │
│    cookie → Bearer       │        │  • X-Guest-Id            │
│  • strips cookies both   │        │  • credentials: omit     │
│    ways                  │        │  • NO cookies ever       │
└─────────────┬────────────┘        └─────────────┬────────────┘
              │ Bearer (server→server)             │ Bearer (device→API, HTTPS)
              ▼                                    ▼
┌────────────────────────────────────────────────────────────────────┐
│ API  apps/api (NestJS, /v1)  Railway  — api role + worker role      │
│ guards: throttle → db-rate-limit → signed-request → CSRF → JWT →    │
│         admin → RBAC → step-up → customer-permissions               │
│ transport rule: CSRF applies iff the request carries a session      │
│                 cookie; Bearer-only requests have no CSRF surface   │
└──┬─────────┬──────────┬───────────┬───────────┬───────────┬────────┘
   │         │          │           │           │           │
   ▼         ▼          ▼           ▼           ▼           ▼
Postgres   Redis     Meilisearch  R2 (+sharp   Cashfree PG  Expo Push
(Drizzle)  (L2 cache, (search,    variants     REST +       Service
           throttle,  suggest)    150/320/     webhook      (FCM/APNs)
           BullMQ)                640/1280)                     │
                                                                ▼
Admin web (Next.js, Vercel) ⇄ API directly with                device
  admin_refresh_token cookie + X-CSRF-Token  ← CSRF guard is load-bearing here

Observability: API → Sentry (optional, env) + OTEL (optional); Web → GTM only;
Mobile → Sentry (@sentry/react-native) + first-party events → POST /analytics/events/batch
Email: Resend via BullMQ. Shipping: Shiprocket REST + webhook.
```

Communication rules:
- Both clients speak the same REST contract (`/v1`, `@repo/types` envelope). The mobile app never touches the Next.js server or its proxy.
- Only the API talks to Postgres, Redis, Meilisearch, R2 (writes), Cashfree, Shiprocket, Resend and Expo Push. Devices read images from R2's public hostname directly.
- Cashfree's native SDK on the device talks to Cashfree only with a `paymentSessionId` minted by the API; the device never holds Cashfree credentials.

---

## 2. Mobile application architecture

| Concern | Decision | Notes |
|---|---|---|
| Expo architecture | Expo SDK (current stable at Phase 2; verify `npx create-expo-app@latest --template`), **development build** via EAS, New Architecture on, Hermes | Expo Go cannot load the Cashfree native module or push on Android |
| Routing | `expo-router` with typed routes; file paths mirror web URLs | makes §11 deep links a table, not code |
| Folder model | feature-based (`src/features/<name>/{api,hooks,components,screens,schema}`) + `src/core/*` | screens in `app/` are thin composition only |
| API layer | one `fetch`-based client: base URL from config, 10s/25s timeouts, AbortController, retry only for GET/HEAD and idempotent order creation, 401 → single-flight refresh, normalized `ApiClientError { status, code, message, details }` | mirrors `apps/web/lib/api-client.ts` semantics without the proxy |
| Server state | TanStack Query v5, `staleTime` mirrors API `Cache-Control`, persisted cache (MMKV) for catalog GETs, `useInfiniteQuery` for lists | query keys in one module, shared shape with web `lib/query-keys.ts` |
| Client state | Zustand stores only for: auth status snapshot, checkout draft (address id, coupon, payment method, idempotency key), UI (filter sheet, search overlay) | cart/wishlist are **server state** (API is authoritative) |
| Authentication | SecureStore for access+refresh, in-memory access token cache, session restore on boot, refresh rotation with grace, logout revokes server session | §5 |
| Navigation | bottom tabs (Home, Categories, Search, Cart, Account) + stack per tab; modals for auth, filters, variant picker, coupon; checkout as a stack outside tabs | native back, safe areas, predictive back on Android |
| UI/design system | native components built from `@repo/config/tokens` (colors, type scale, spacing, radius, shadow, motion); fonts Inter + Manrope bundled via `expo-font` | `packages/ui` is Radix/Tailwind and is not imported |
| Utilities | money/format/age helpers; reuse `@repo/utils` only for pure functions after a Node-API audit | `hashToken`, HMAC helpers are server-only and never imported |
| Error handling | every screen has `ScreenState` (loading / empty / error+retry / content); user copy from a message map keyed by `error.code`; developer detail only to Sentry | never render `error.message` from 5xx |
| Analytics | first-party events queued and flushed to `POST /analytics/events/batch` (already public + idempotent) with `X-Client-Platform` | vendor SDK optional later |
| Observability | `@sentry/react-native`: crashes, ANR, slow/frozen frames, app-start, HTTP breadcrumbs with redaction, release + dist tied to EAS build | source maps uploaded at build |

---

## 3. Proposed repository structure (adapted to the real monorepo)

Existing (unchanged): `apps/web`, `apps/admin`, `apps/api`, `database`, `packages/{config,db,types,ui,utils}`, `turbo.json`, `pnpm-workspace.yaml` (`apps/*` already matches `apps/mobile`).

```
apps/mobile/
├── package.json              # name "@toy-ecom/mobile"; scripts: dev, lint, typecheck, test, build (expo export), clean
├── app.config.ts             # Expo config: ids, scheme "khilonajunction", plugins, per-profile env via EAS
├── eas.json                  # profiles: development (dev-client), preview (internal), production
├── metro.config.js           # monorepo: watchFolders = repo root; resolve packages/*
├── babel.config.js / tsconfig.json (extends @repo/config/typescript/base.json)
├── jest.config.js            # jest-expo
├── app/                      # expo-router — routes only, ≤ 40 lines each
│   ├── _layout.tsx           # Providers: QueryClient, Auth, Theme, Sentry, Notifications, Linking
│   ├── (tabs)/_layout.tsx    # bottom tabs
│   ├── (tabs)/index.tsx      # Home
│   ├── (tabs)/categories/index.tsx
│   ├── (tabs)/search.tsx
│   ├── (tabs)/cart.tsx
│   ├── (tabs)/account/index.tsx
│   ├── products/[slug].tsx
│   ├── categories/[slug]/index.tsx   categories/[slug]/[sub].tsx
│   ├── brands/[slug].tsx      collections/[slug].tsx     explore/[type]/[slug].tsx
│   ├── checkout/_layout.tsx  index.tsx  address.tsx  payment.tsx  result.tsx
│   ├── account/orders/index.tsx  account/orders/[id].tsx  account/addresses.tsx
│   │   account/profile.tsx  account/wishlist.tsx  account/notifications.tsx  account/returns/...
│   ├── auth/login.tsx  auth/otp.tsx  auth/register.tsx  auth/forgot.tsx
│   ├── pages/[slug].tsx  policies/[slug].tsx   # CMS content in-app
│   └── +not-found.tsx
├── src/
│   ├── core/
│   │   ├── config/env.ts            # typed read of EXPO_PUBLIC_* + app.config extra; fails fast if missing
│   │   ├── api/client.ts  errors.ts  query-client.ts  query-keys.ts  headers.ts
│   │   ├── auth/token-store.ts (SecureStore)  session.ts (restore/refresh/logout)  auth-provider.tsx  guest-id.ts
│   │   ├── storage/mmkv.ts  query-persister.ts
│   │   ├── observability/sentry.ts  logger.ts (redaction)  
│   │   ├── analytics/events.ts  queue.ts
│   │   ├── notifications/push.ts  handlers.ts
│   │   ├── linking/routes.ts (URL → route map, single source used by AASA/assetlinks docs)  handler.ts
│   │   ├── network/netinfo.ts  OfflineBanner.tsx
│   │   ├── ui/tokens.ts  Text  Button  Pressable  Card  Skeleton  Sheet  Toast  Price  Rating
│   │   │      Badge  AppImage (variant picker)  EmptyState  ErrorState  ScreenState  Form*
│   │   └── utils/money.ts  format.ts  age.ts  ids.ts
│   └── features/
│       ├── auth/       api.ts hooks.ts screens/ components/ schema.ts
│       ├── home/       api.ts hooks.ts components/ (BannerCarousel, ProductRail, ShopByCategory, CmsBlocks)
│       ├── catalog/    (categories, listing, filters sheet, sort)
│       ├── search/     (overlay, suggestions, results)
│       ├── product/    (gallery, buy box, variants, related, reviews)
│       ├── cart/       ├── coupons/    ├── addresses/   ├── checkout/  ├── payments/ (Cashfree state machine)
│       ├── orders/     ├── wishlist/   ├── reviews/     ├── returns/   ├── notifications/ ├── account/
├── assets/                   # icons, splash, fonts, mascot
├── __tests__/                # unit + integration (msw)
├── e2e/                      # Maestro flows
└── README.md                 # setup, env, run, build, release (Phase 2 deliverable)
```

Turbo: `apps/mobile` participates in `lint`, `typecheck`, `test` automatically. Its `build` script is `expo export --platform all` (JS bundle only, no native toolchain) so `pnpm build` in CI stays green. Native builds run on EAS, not Turbo.

Root additions (Phase 2): `.github/workflows/mobile-build.yml`, `mobile-submit.yml`; `pnpm.overrides` scoped to `apps/mobile` for React/RN pins if needed.

---

## 4. Shared code strategy

| Candidate | Verdict | Reason |
|---|---|---|
| `packages/types` (exists: Zod + TS contracts incl. `ApiResponse`, `SearchView`, `ProductView`, cart/order/auth types) | **Share as-is** | Already the API's public contract and consumed by web/admin; zero runtime deps beyond `zod`. Mobile imports only types + the few Zod schemas it needs. |
| `packages/config/tokens` (exists) | **Share as-is** | Plain TS constants; the app's theme is derived from them. ESLint/TS presets reused too. |
| `packages/utils` (exists) | **Share selectively** | Pure helpers (money, slug, GST maths) yes; anything touching `crypto`/Node stays out. Enforce with an ESLint `no-restricted-imports` rule in the app. |
| `packages/ui` (exists, Radix/Tailwind) | **Do not share** | Web DOM only. |
| `packages/api-client` (new) | **Do not create in v1** | Web's client is proxy/cookie-shaped; mobile's is bearer/SecureStore-shaped. The shared part is the envelope + error codes, which already live in `packages/types`. Creating a package now would couple two different transports. Revisit only if a third client appears. |
| `packages/validation` (new) | **Do not create** | Zod schemas already live in `packages/types`; adding a package would split them. Mobile form schemas that are UI-specific stay in the app. |
| `database` | **Never imported by mobile** | Server-only. |

Net: **no new shared package**. Sharing happens through the two packages that already exist.

---

## 5. Authentication architecture

### 5.1 Principles
1. Mobile is a **bearer-transport** client: it authenticates every call with `Authorization: Bearer <access JWT>` and never holds or sends cookies.
2. The **refresh token is the session**; the access token is a 15-minute derivative (unchanged server constants `JWT_ACCESS_EXPIRES_IN=15m`, refresh 180 days via `rememberMe`, rotation + 60s replay grace, reuse → revoke all).
3. Secrets: only the user's own tokens live on the device, in `expo-secure-store` (iOS Keychain `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`, Android Keystore-backed EncryptedSharedPreferences). No API secret, no Cashfree key, no signing secret.
4. A **transport is fixed at issuance and recorded on the session row**, so the server never has to guess who it is talking to on later requests (§6).

### 5.2 Storage layout (device)
| Key (SecureStore) | Value | Lifetime |
|---|---|---|
| `kj.session.refresh` | opaque refresh token (48 bytes hex) | until rotation/logout |
| `kj.session.access` | access JWT | 15 min; also cached in memory |
| `kj.session.expiresAt` | epoch ms of access expiry | derived from `expiresIn` |
| `kj.session.user` | `{id,email,firstName,lastName,role}` snapshot | for instant UI on boot |
| `kj.guest.id` | `guest_<uuidv4>` | rotated after merge |
| `kj.device.id` | install id (`expo-application`) | app lifetime |

MMKV (non-secret): query cache, last-selected pincode, UI prefs. Never tokens.

### 5.3 Sequences

**Signup / registration**
```
App                         API (/v1)                          DB
 │ POST /auth/register {email,password,firstName,...}          │
 │ X-Auth-Transport: bearer, X-Client-Platform: android         │
 │ ──────────────────────────────▶ validate DTO                 │
 │                                 create user, prefs, loyalty ─▶
 │                                 issueSession(transport=bearer,
 │                                   platform, deviceId) ──────▶ refresh_tokens + sessions
 │                                 send verification email (queue)
 │ ◀── 201 {user, tokens{access,refresh,expiresIn}, refreshTtlMs}
 │     NO Set-Cookie (bearer transport)                        │
 │ SecureStore.set(refresh, access, expiresAt, user)            │
 │ POST /cart/merge {guestId}; POST /wishlist/merge {guestId}   │
 │ rotate guest id                                              │
```

**Email OTP (primary login on web today, primary on mobile)**
```
 │ POST /auth/otp/send {identifier:email,type:'email'}  (10/min throttle)
 │ ◀── 200 {message}           (OTP emailed via Resend, inline, provider-checked)
 │ user types 6 digits (iOS/Android OTP autofill from mail app is not available; paste allowed)
 │ POST /auth/otp/verify-login {identifier,type,code}   (5/min throttle, 5 attempts)
 │ ◀── 200 {user, tokens, refreshTtlMs=180d}   NO Set-Cookie
 │ store → merge carts → home
```

**Password login**: `POST /auth/login {email,password,rememberMe:true}` → same response shape; lockout after 5 failures for 15 min (existing). Mobile always sends `rememberMe:true` (180-day session), which is the native-app norm.

**Access token use**: every request adds `Authorization: Bearer`; `X-Guest-Id` is sent while a guest id exists (server ignores it when a user is present except for merge).

**Refresh (silent)**
```
 │ before a call: if now > expiresAt - 30s → refreshOnce()
 │ refreshOnce(): single-flight promise; POST /auth/refresh {refreshToken}
 │ ◀── 200 {accessToken, refreshToken(new), expiresIn, refreshTtlMs}
 │ SecureStore write both atomically (write refresh first, then access)
 │ 401 "Refresh token expired|Invalid|reuse detected" → clear session → signed-out state
 │ network error → keep old tokens; retry with backoff; UI stays signed-in (offline)
```
Concurrency: all callers await the same in-flight promise; if two app processes race (widget/background task), the server's 60s replay grace absorbs the loser exactly as designed for the web proxy.

**Expired access token mid-request**: client receives 401 → if not already refreshing, refresh → replay the original request once (GET/HEAD/DELETE/PUT and any POST that carries an idempotency key; other POSTs surface the error). Never replay `/payments/session`.

**Unauthorized responses**: 401 with `error.code` from the exception filter → refresh path above; 403 → show "not allowed" (never loop); 429 → respect `Retry-After`/`X-RateLimit-*` headers with a friendly message.

**Logout**
```
 │ POST /auth/logout {refreshToken}  (revokes this session only — existing server semantics)
 │ DELETE /notifications/devices/:token (new, §10) — best effort
 │ SecureStore.clear(session keys); queryClient.clear(); new guest id
 │ "Sign out everywhere" → POST /auth/logout-all
```

**App restart (cold start)**
```
 │ read SecureStore (≈ 5–15ms) in parallel with first paint of splash
 │ if refresh present: render app as signed-in from `user` snapshot immediately
 │   if access still valid → use it; else refreshOnce() in background
 │   refresh fails with 401 → sign-out UI + toast; fails with network → stay signed-in, retry later
 │ if no refresh: guest mode (guest id created if absent)
```

**Guest sessions**: `X-Guest-Id: guest_<uuidv4>` (same format as web middleware) identifies the server-side cart/wishlist for anonymous users. It is not an authentication credential and grants only access to that guest's own cart/wishlist; entropy (122 bits) makes it unguessable. On login/register the app calls `/cart/merge` and `/wishlist/merge` then rotates the id so a later logout does not resurface the previous user's guest cart. Guest checkout is allowed with `guestEmail` exactly as on web; guest order status uses `guestId`/`guestEmail` (existing `assertOrderAccess`).

**OAuth (P1, native)**: Google (expo-auth-session / native Google Sign-In) and Sign in with Apple return an **ID token** to the app; app posts it to `POST /auth/oauth/:provider/native { idToken }` (new); server verifies signature + `aud` (mobile client ids) + `exp`, links/creates the user, and calls the existing `issueSessionForUser`. Apple is mandatory on iOS if Google ships. The web redirect flow stays untouched.

**Email links** (verify-email, reset-password, magic link) are web URLs; in v1 they open the website. The existing reset email links to `${API_URL}/v1/auth/reset-password?token=` while the API only exposes `POST /auth/reset-password` (pre-existing web defect, noted in §20, not a mobile concern).

---

## 6. CSRF architecture (transport-aware, no "trust me I'm mobile")

### 6.1 Why CSRF exists and where it applies
CSRF is possible only when a browser **automatically** attaches a credential (a cookie) to a request an attacker's page triggered. A request whose only credential is an `Authorization` header cannot be forged cross-site: browsers never add that header on their own, and a cross-origin `fetch` that tries to add it triggers a CORS preflight that the API's origin allowlist rejects.

Current API rule (`CsrfGuard`, unchanged): *for unsafe methods, if the request carries `refresh_token` or `admin_refresh_token` cookie → `X-CSRF-Token` header must equal the `csrf_token` cookie.* This is already keyed on **what credential is present**, not on who the client says it is. It stays exactly as it is. The admin app depends on it (it calls the API directly with `credentials:'include'` and the double-submit header). The storefront web never sends cookies to the API — its proxy strips the `cookie` header and drops `set-cookie` — so its CSRF protection is the Next layer: HttpOnly `SameSite=Lax` cookies on the web origin, JSON-only bodies, and Server Actions' built-in origin check. None of that changes.

### 6.2 The actual defect and the correct fix
The defect is on the **issuance** side: `AuthController` sets `refresh_token` + `csrf_token` cookies on every token-issuing response regardless of the client's transport. React Native persists cookies by default, so the app would later send a cookie it never wanted, and the (correct) guard would then demand a CSRF header the app cannot read. The fix is to stop **issuing** cookies to bearer-transport sessions, not to weaken the guard.

### 6.3 Server-side model
1. **Transport declared at issuance, recorded on the session.** Token-issuing endpoints (`register`, `login`, `otp/verify-login`, `magic-link/verify`, `oauth/*/callback|native`, `refresh`) read `X-Auth-Transport: bearer`. Absent or any other value ⇒ `cookie` (today's behaviour, so web/admin are byte-for-byte unchanged). The value is stored as `sessions.transport` (new column, default `'cookie'`).
2. **Bearer transport grants strictly less.** The only effect of declaring `bearer` is that the response omits `Set-Cookie`. An attacker who sets the header gains nothing: they still need valid credentials to get tokens, and they receive a session that has *fewer* delivery channels. A claim that can only reduce privilege needs no proof.
3. **Refresh honours the session's transport, not the request's.** `POST /auth/refresh`: the presented refresh token is looked up; if its session is `bearer`, the token must have arrived in the **body** — a bearer-session token presented via the cookie fallback is rejected (`transport_mismatch`) and treated as reuse. This blocks the one cross-flow attack: planting a stolen mobile refresh token into a browser cookie to obtain a cookie session that the double-submit guard would then protect for the attacker. Cookie-session tokens behave as today.
4. **Guards never read `X-Auth-Transport` or `X-Client-Platform`.** `CsrfGuard`, `JwtAuthGuard`, `AdminAuthGuard`, RBAC and step-up decide only from cookies, bearer tokens and database state. `X-Client-Platform` is metadata for `orders.channel`, search `source`, analytics and session display ("Android app · Pixel 8"); it is validated as an enum and has no security effect.
5. **Access tokens are header-only.** `JwtStrategy` already extracts from `Authorization` only; there is no cookie fallback for access tokens and none will be added.
6. **Logout and logout-all** already accept the refresh token in the body; for bearer sessions the cookie-clearing calls are no-ops (nothing was set).

### 6.4 Request flows
```
WEB (storefront)  browser ──cookie──▶ Next proxy ──Bearer, no cookies──▶ API
                  CSRF: Next layer (SameSite=Lax + Server Action origin check); API guard idle
WEB (admin)       browser ──admin_refresh_token cookie + X-CSRF-Token──▶ API
                  CSRF: API CsrfGuard double-submit (unchanged, load-bearing)
MOBILE            app ──Authorization: Bearer, X-Guest-Id, credentials:omit──▶ API
                  no cookie present ⇒ CsrfGuard has nothing to protect and passes (unchanged code path)
                  server never sets cookies for this session (transport=bearer)
ATTACK  cross-site page → API with victim's cookie: still needs X-CSRF-Token ⇒ 403 (unchanged)
ATTACK  cross-site page → API with "X-Auth-Transport: bearer": custom header ⇒ preflight ⇒ CORS reject
ATTACK  stolen mobile refresh token planted as browser cookie ⇒ refresh rejects transport mismatch
ATTACK  request "claims mobile" to skip CSRF: impossible — the guard never consults the claim
```

### 6.5 Files touched by the design (implementation in Phase 5 after approval)
`apps/api/src/modules/auth/auth.controller.ts` (read header, conditional cookie set), `auth.service.ts` (`issueSession` gets `transport`+`platform`, `refresh` enforces transport), `auth.repository.ts` (persist columns), `database/src/schema/auth.ts` + migration `0075_session_transport.sql` (`sessions.transport varchar(10) default 'cookie'`, `sessions.client_platform varchar(10) null`), `apps/api/test/auth.service.spec.ts` + new `auth-transport.spec.ts`. `CsrfGuard` is not modified.

---

## 7. Mobile API contract

Conventions: base `EXPO_PUBLIC_API_URL` = `https://<api-host>/v1`. Envelope `{ success, data, meta?, error }`. Errors: `error.code` ∈ `VALIDATION_ERROR | UNAUTHORIZED | FORBIDDEN | NOT_FOUND | CONFLICT | RATE_LIMITED | INTERNAL_ERROR | STEP_UP_REQUIRED | …`, `error.details[]` for fields. Bodies must contain **only** DTO fields (`forbidNonWhitelisted`). Auth column: `P` public, `O` optional auth (guest id honoured), `U` user bearer required. Cache = API `Cache-Control` → mobile `staleTime`. Idem = idempotency behaviour.

### Auth
| Feature | Endpoint | M | Auth | Request | Response | Cache | Errors | Idem |
|---|---|---|---|---|---|---|---|---|
| Register | `/auth/register` | POST | P | `{email,password,firstName,lastName?,phone?}` + `X-Auth-Transport: bearer` | `{user,tokens,refreshTtlMs}` | no | 409 email exists, 429 (10/min) | no (409 on repeat) |
| Login | `/auth/login` | POST | P | `{email,password,rememberMe:true}` | same | no | 401, 403 locked, 429 | n/a |
| OTP send | `/auth/otp/send` | POST | P | `{identifier,type:'email'}` | `{message}` | no | 503 mail down, 429 | resend-safe |
| OTP verify+login | `/auth/otp/verify-login` | POST | P | `{identifier,type:'email',code}` | `{user,tokens,refreshTtlMs}` | no | 400 invalid/expired/attempts, 429 (5/min) | n/a |
| Refresh | `/auth/refresh` | POST | P | `{refreshToken}` | `{accessToken,refreshToken,expiresIn,refreshTtlMs}` | no | 401 expired/invalid/reuse/transport | replay-safe 60s |
| Logout | `/auth/logout` | POST | U | `{refreshToken}` | `{message}` | no | 401 | yes |
| Logout all | `/auth/logout-all` | POST | U | — | `{message}` | no | 401 | yes |
| Forgot / reset | `/auth/forgot-password`, `/auth/reset-password` | POST | P | `{email}` / `{token,password}` | `{message}` | no | 400, 429 | yes |
| Change password | `/auth/change-password` | POST | U | `{currentPassword,newPassword}` | `{message}` | no | 400 | yes |
| Sessions | `/auth/sessions`, `/auth/sessions/:id` | GET / DELETE | U | — | list / `{message}` | 0 | 401 | yes |
| OAuth native (new) | `/auth/oauth/:provider/native` | POST | P | `{idToken}` | `{user,tokens,refreshTtlMs}` | no | 401 bad token | n/a |
| Me | `/users/me` | GET | U | — | `{id,email,firstName,lastName,phone,avatarUrl,emailVerifiedAt,role}` | 60s | 401 | — |

### Home
| Feature | Endpoint | M | Auth | Request | Response | Pag. | Cache | Errors | Idem |
|---|---|---|---|---|---|---|---|---|---|
| Aggregated home | `/homepage` | GET | P | — | `HomepageData` (banners, hero, sections, categories, brands, collections, 4 product rails, reviews, announcements, shopByCategory, trustedBrands, chooseYourAdventure) | — | `max-age=60, swr=120` → stale 60s, persisted | 5xx → last-good | — |
| Banner slots | `/homepage/banners` | GET | O | — | `HomepageBannersPayload{slots,byPosition}` | — | 60s | — | — |
| CMS home blocks | `/cms/homepage` | GET | P | — | `{blocks[]}` | — | 60s | — | — |
| Merch sections / age groups | `/content/sections?placement=homepage`, `/content/age-groups` | GET | P | — | arrays | — | 300s | — | — |
| Banner analytics | `/banners/items/:id/impression`, `/click` | POST | P | — | null | — | — | ignore failures | dedupe client-side per session |
| Recommendations | `/recommendations/:block` | GET | O | `X-Guest-Id` | `CardView[]` | — | 60s | — | — |

### Categories / catalog
| Feature | Endpoint | M | Auth | Request | Response | Pag. | Cache | Errors | Idem |
|---|---|---|---|---|---|---|---|---|---|
| Tree | `/categories/tree` | GET | P | — | `CategoryNode[]` | — | 300s persisted | — | — |
| List / detail | `/categories`, `/categories/:slug?page&limit&sort&subcategory&minPrice&maxPrice&brand&age…` | GET | P | query | `Category[]` / `CategoryDetail{category,products,meta}` | page/limit ≤100 | 60s | 404 | — |
| Brands / collections | `/brands[/:slug]`, `/collections[/:slug]` | GET | P | query | list/detail | page/limit | 60–3600s | 404 | — |
| Products | `/products?category&brand&minPrice&maxPrice&ageMin&ageMax&sort&featured&page&limit` | GET | P | query | `SearchView[]` + `meta{page,limit,total}` | page/limit | 30s | — | — |
| Product detail | `/products/:slugOrId` | GET | O | — | `StorefrontPdpResponse` (variants, images(+variants after §18), pricing, inventory, attributes, badges, related, reviews summary) | — | 300s | 404 | — |
| Discovery | `/discovery`, `/discovery/:type`, `/discovery/:type/:slug`, `…/products?page&limit` | GET | P | query | nav / landing / `SearchView[]` | page/limit | 300s / 60s | 404 | — |
| Reviews | `/products/:productId/reviews?page&limit` | GET | P | — | list + meta | page/limit | 60s | — | — |

### Search
| Feature | Endpoint | M | Auth | Request | Response | Pag. | Cache | Errors | Idem |
|---|---|---|---|---|---|---|---|---|---|
| Search | `/search?q&categoryId&brandId&brand&minPrice&maxPrice&ageMin&ageMax&age&minRating&inStock&sort&limit&offset` | GET | O | query (`X-Guest-Id`) | `SearchResult{products,facets,total,…}` | limit/offset | 30s | 503 search down → fallback message | abort previous |
| Suggestions | `/search/suggestions?q&limit=8` | GET | P | — | `{suggestions,trending}` | — | 30s | — | debounce 250ms |
| Trending | `/search/trending?limit` | GET | P | — | list | — | 300s | — | — |
| Click | `/search/click` | POST | P | `{query}` | null | — | — | fire-and-forget | — |

### Wishlist
| Feature | Endpoint | M | Auth | Request | Response | Cache | Errors | Idem |
|---|---|---|---|---|---|---|---|---|
| List | `/wishlist` | GET | O | `X-Guest-Id` | `WishlistItem[]` | 30s | — | — |
| Add / remove | `/wishlist/items`, `/wishlist/items/:id` | POST / DELETE | O | `{productId,variantId?}` | list | invalidate | 404 | optimistic + rollback |
| Move to cart / clear | `/wishlist/items/:id/move-to-cart`, `/wishlist/clear` | POST | O | — | list/cart | invalidate | 400 stock | — |
| Merge | `/wishlist/merge` | POST | U | `{guestId}` | list | — | — | yes |

### Cart
| Feature | Endpoint | M | Auth | Request | Response | Cache | Errors | Idem |
|---|---|---|---|---|---|---|---|---|
| Get | `/cart` | GET | O | `X-Guest-Id` | `Cart{items,savedItems,totals,appliedCoupon,…}` | 0 (always fresh) | — | — |
| Preview | `/cart/preview?couponCode&pincode&giftWrap&buyNowVariantId&buyNowQuantity` | GET | O | query | `Cart` with totals | 0 | 400 | — |
| Add | `/cart/items` | POST | O | `{variantId,quantity}` | `Cart` | invalidate | 400 stock/max qty | not optimistic |
| Update / remove | `/cart/items/:id` | PATCH / DELETE | O | `{quantity}` | `Cart` | invalidate | 400/404 | not optimistic |
| Save for later / restore / remove saved | `/cart/items/:id/save`, `/cart/saved/:id/restore`, `/cart/saved/:id` | POST/POST/DELETE | O | — | `Cart` | invalidate | 404 | — |
| Meta | `/cart/meta` | PATCH | O | `{giftMessage?,specialInstructions?,giftWrap?}` | `Cart` | invalidate | 400 | yes |
| Merge | `/cart/merge` | POST | U | `{guestId}` | `Cart` | invalidate | — | yes |

### Coupons
| Feature | Endpoint | M | Auth | Request | Response | Errors | Idem |
|---|---|---|---|---|---|---|---|
| Validate | `/coupons/validate` | POST | O | `{code,subtotal?}` | validity + discount | 400 with reason | yes |
| Apply / remove on cart | `/cart/coupon` | POST / DELETE | O | `{code}` | `Cart` | 400 expired/min order/usage | yes |
| Active promotions | `/marketing/promotions/active`, `/marketing/promotions/:slug` | GET | P | — | list/detail (cache 300s) | 404 | — |

### Addresses
| Feature | Endpoint | M | Auth | Request | Response | Errors | Idem |
|---|---|---|---|---|---|---|---|
| List / create | `/users/me/addresses` | GET / POST | U | `{fullName,phone,email?,line1,line2?,landmark?,city,state,postalCode,country:'IN',type?,isDefault?}` | `Address[]` / `Address` | 400 details | POST not idempotent → disable button while pending |
| Update / delete | `/users/me/addresses/:id` | PATCH / DELETE | U | partial | `Address` / null | 404 | yes |
| Pincode | `/checkout/pincode/:pin` | GET | P | — | `{pincode,city,state,district}` | 404 | — (cache 1d) |
| Delivery estimate | `/shipping/estimate?pincode` | GET | P | — | `{estimatedDays,…}` | — | — |

### Checkout
| Feature | Endpoint | M | Auth | Request | Response | Errors | Idem |
|---|---|---|---|---|---|---|---|
| Validate | `/checkout/validate` | POST | O | `{shippingAddress,billingAddress?,couponCode?,pincode?,giftWrap?,buyNowVariantId?,buyNowQuantity?}` | `CheckoutValidation{cart,shippingAmount,taxAmount,discountAmount,totalAmount,estimatedDeliveryDays,couponApplied,valid}` | 400 empty/stock | yes (re-run on every summary change) |
| Create order | `/checkout/orders` | POST | O | validate fields + `{idempotencyKey:uuid,notes?,guestEmail?,paymentMethod:'online'|'cod',giftMessage?}` | `OrderDetail{id,orderNumber,status:'pending',paymentStatus:'pending',items,totalAmount,…}` | 400 fraud/stock/guest email | **server idempotent by key**; same key returns same order |
| Status | `/checkout/orders/:id/status` | GET | O | `X-Guest-Id`/`?guestEmail` | `{status,paymentStatus,orderId,orderNumber}` | 404 (not owner) | — |
| COD confirm | `/checkout/orders/:id/confirm-cod` | POST | O | `{guestEmail?}` | order | 400 flag off | yes |

### Payments
| Feature | Endpoint | M | Auth | Request | Response | Errors | Idem |
|---|---|---|---|---|---|---|---|
| Session | `/payments/session/:orderId` | POST | O | `{guestEmail?}` | `{paymentSessionId,cashfreeOrderId,orderId,transactionId,paymentEnv:'sandbox'|'production'}` | 400 already paid / not payable / fraud / stock gone on retry, 503 gateway | **not** idempotent (new attempt each call) — UI lock + only after SDK closed |
| Verify | `/payments/verify/:orderId?guestEmail` | GET | O | — | `{status:'captured'|'pending'|'failed',orderId,orderNumber,paymentStatus}` | 404 | yes; poll ≤10×4s |
| Webhook | `/webhooks/cashfree` | POST | Cashfree | HMAC | — | — | server idempotent |

### Orders
| Feature | Endpoint | M | Auth | Request | Response | Pag. | Cache | Errors | Idem |
|---|---|---|---|---|---|---|---|---|---|
| List | `/orders?page&limit&status&search&sort=newest` | GET | U | — | `OrderSummary[]` + meta | page/limit | 30s | 401 | — |
| Detail | `/orders/:id` | GET | U | — | `OrderDetail` incl. `items`, `statusHistory`, `shipment{awbCode,courierName,status,trackingUrl}` | — | 30s; 5s while `pending` | 404 | — |
| Cancel | `/orders/:id/cancel` | POST | U | `{reason?}` | order | 400 not cancellable | yes |
| Reorder | `/orders/:id/reorder` | POST | U | — | cart | 400 stock | no → confirm dialog |
| Invoice | `/orders/:id/invoice` | GET | U | — | `application/pdf` bytes | — | 404 | download to cache, share sheet |
| Guest track | `/orders/track` | POST | P | `{orderNumber,email}` | tracking summary | 429 (5/min) | — |
| Returns | `/returns*` | mixed | U | per existing DTOs | — | — | — | Phase 15 |

### Notifications
| Feature | Endpoint | M | Auth | Request | Response | Errors | Idem |
|---|---|---|---|---|---|---|---|
| Inbox | `/notifications?page&limit`, `/notifications/unread-count` | GET | U | — | list / `{count}` | 401 | — (poll on foreground; SSE `/notifications/stream` not used on mobile) |
| Read / delete | `/notifications/:id/read`, `/notifications/read-all`, `/notifications/:id`, `/notifications` | PATCH / DELETE | U | — | null | 404 | yes |
| Preferences | `/users/me/preferences` | GET / PATCH | U | `{notificationPush,marketingEmail,…}` | prefs | 400 | yes |
| Register device (new) | `/notifications/devices` | POST | U | `{expoPushToken,platform,appVersion,deviceId,locale}` | `{id}` | 400 | upsert by token |
| Unregister (new) | `/notifications/devices/:token` | DELETE | U | — | null | 404 ignored | yes |
| Analytics | `/analytics/events/batch` | POST | P | `{events:[{name,ts,idempotencyKey,props}]}` | null | — | server idempotent |
| Public settings / flags | `/settings/public`, `/feature-flags` | GET | P | — | settings (`cod_enabled`, min app version after §18) | 300s | — |

---

## 8. Image architecture

### 8.1 What the DAM actually produces (verified)
- Source of truth: `media_assets` (`r2_key`, `public_url`, `width`, `height`, `blur_hash`, `alt_text`) with `media_variants` (`asset_id`, `variant_type`, `public_url`, `width`, `height`; unique per asset+type).
- Variants generated by `media-processing.service.ts` on the `MEDIA_PROCESS` queue: **`thumbnail` 150 px, `small` 320 px, `medium` 640 px, `large` 1280 px** (original format, width-constrained, height proportional) plus **`webp` 1280** and **`avif` 1280**.
- Storefront resolution: `pim/media-resolver.service.ts` joins `product_media → media_assets` and returns one `url` (+ alt) per image, with a legacy fallback to `product_images.url` (which may have `width/height/blur_hash` but no variants). Neither path exposes `media_variants` today.
- Delivery: R2 public hostname (`R2_PUBLIC_URL`, `*.r2.dev` fallback). No Cloudflare Image Resizing is configured in the repo.

### 8.2 Contract change (backend §18 P0-2)
Resolver returns, per image: `{ url, alt, width, height, blurHash, variants: { thumbnail?, small?, medium?, large?, webp?, avif? } }`. `SearchView.thumbnailUrl` stays; add `SearchView.thumbnail?: { small, medium }` for cards. Legacy `product_images` rows return `variants: {}` and the app falls back to `url`.

### 8.3 Sizing policy (device pixel ratio aware)
| Surface | Rendered width (dp) | Variant chosen (≤ 2× dp → px) | Notes |
|---|---|---|---|
| Home rails, category grid (2 col), search results, wishlist, cart lines | 160–190 dp | `small` (320) on 1–2×; `medium` (640) on 3× | ~15–35 KB per card |
| Category tiles / brand logos | 80–120 dp | `thumbnail` (150) at 1×, `small` at 2–3× | |
| Product gallery (full width) | 360–430 dp | `medium` (640) at 1×, `large` (1280) at ≥2× | `webp`/`avif` variant preferred when present (expo-image decodes both) |
| Gallery zoom / pinch | — | `large` (1280) | never original |
| Order/cart thumbnails | 64–80 dp | `thumbnail` (150) → `small` at 3× | |

Picker rule: `pick(variants, targetPx = ceil(renderDp × min(PixelRatio, 3)))` → smallest variant with width ≥ targetPx, else largest available, else `url`. Prefer `avif` > `webp` > sized variant only for the gallery (their width is 1280).

### 8.4 Caching, placeholders, CDN
- `expo-image` with `cachePolicy="memory-disk"`, `recyclingKey=asset id`, `priority` high above the fold, `transition` 150 ms. Disk cache bounded by the OS; the app clears it on logout only if the user opts to "clear cache".
- Placeholders: `blurHash` from the API when present; otherwise brand-tinted skeleton. Never a gray box with no size: every image slot has explicit aspect ratio (1:1 cards, 4:5 gallery) to avoid layout shift.
- CDN: R2 public URLs are served through Cloudflare's edge; assets are immutable (keyed by upload timestamp) so long `Cache-Control` from R2 is honoured by the on-device HTTP cache. If §18 P0-2 reveals poor variant coverage for legacy assets, the alternative is enabling Cloudflare Image Resizing on the R2 custom domain (`/cdn-cgi/image/width=320,format=auto/...`), decided in Phase 3 with production data.
- Retina: the picker above; never request `large` for a card; enforce with a unit test on the picker and a runtime warning in dev when a card image exceeds 2× its box.

---

## 9. Cashfree payment architecture (mobile)

```
Mobile app                           API                                  Cashfree
─────────                            ───                                  ────────
1 POST /checkout/validate ──────────▶ re-price + stock check
2 POST /checkout/orders {idempotencyKey K} ─▶ pending order + 30-min reservation
   (button locked; K reused on retry after a network error → same order back)
3 POST /payments/session/:orderId ──▶ order payable? fraud? → create CF order ───▶ /pg/orders
   ◀─ {paymentSessionId, paymentEnv}                                        ◀─ payment_session_id
4 CFPaymentGatewayService.doPayment(session, env=paymentEnv)  (native SDK, drop-in / UPI intent)
   ┌─ onVerify(orderId)  ─────┐  ┌─ onError(err, orderId) ─┐  ┌─ user closes ─┐
   ▼                          ▼  ▼                         ▼  ▼               ▼
5 GET /payments/verify/:orderId  (poll: attempt 1 immediately, then every 4s, max 10 ≈ 40s)
   ◀─ captured | pending | failed  (server asks Cashfree, checks amount/currency, claims capture atomically)
6 Webhook /webhooks/cashfree (parallel, HMAC, idempotent) → same confirmPaidOrder → no double confirm
7 Final state read from the order (GET /orders/:id or /checkout/orders/:id/status); app invalidates
   cart + orders queries and shows Result screen
```

State machine on device (feature `payments`): `idle → creatingOrder → creatingSession → sdkOpen → verifying(n) → success | failedDefinitive | pendingUnresolved | closedByUser | error(retryable)`.

| Case | What the app does | What the server guarantees |
|---|---|---|
| **Success** | verify returns `captured` → success screen with order number; analytics `purchase`; clear checkout draft | `claimPaymentCapture` is atomic; post-confirm side effects queued |
| **User closes SDK** | treat as `closedByUser`, **not** failed: run one verify (a UPI intent may still complete); if `pending` show "No payment taken yet. Your order is saved" with **Pay now** (new session) and **Change payment**; never mark order failed client-side | `USER_DROPPED` webhook is ignored for superseded attempts; order stays `pending` until backend decides |
| **Payment failure** | SDK error or verify `failed` → failure screen with reason category; **Retry** → step 3 again (server reopens the order, re-reserves stock; if stock gone → 400 "no longer in stock" → back to cart) | reservation released on failure; retry re-reserves before a new session |
| **Network failure during 2** | retry POST with the **same K** (safe: server dedupes) with backoff up to 3×; if still failing → "Could not place order, nothing was charged" | unique `idempotency_key` + in-transaction re-check |
| **Network failure during 3** | never auto-retry session creation blindly; first GET `/checkout/orders/:id/status` — if `pending` and no payment, allow the user to tap Pay again | each session call creates a new attempt; harmless but avoid spam |
| **Network failure during 5** | keep polling with jittered backoff until 40s budget; then `pendingUnresolved` | webhook will settle; order visible under Orders with "Confirming payment" |
| **Webhook delay** | `pendingUnresolved` screen: "We're confirming with your bank. You'll get a notification." Orders list refetches every 5s while `pending` for up to 10 min in foreground; push (§10) on confirmation | 30-min reservation TTL; late capture flagged (existing) |
| **Duplicate taps** | Pay button disabled from tap until SDK closes; order creation has K; session creation guarded by a mutex in the store | server: `paymentStatus==='captured'` → 400 "already paid" |
| **Already-paid order** (user backs into checkout, or second device) | session returns 400 already paid → route to order detail | verify short-circuits to `captured` |
| **App killed mid-payment** | on restart, if a checkout draft with `orderId` exists → resume at step 5 (verify), never at step 2 | order state is authoritative |
| **COD** | `POST /checkout/orders/:id/confirm-cod` (flag `cod_enabled`) → success | unchanged |

Sandbox vs production is decided **only** by the server's `paymentEnv`; the app never hard-codes a mode. Amount displayed comes from `validate`/order detail; the charge is the stored order total. Optional server tweak: omit `order_meta.return_url` (web URL) for bearer sessions — harmless if left.

---

## 10. Push notification architecture

```
device ── expo-notifications.getExpoPushTokenAsync() ──▶ app ── POST /notifications/devices ──▶ device_tokens
order/payment/shipment events (existing services) ──▶ notification-dispatch ──▶ push_notifications (outbox row)
worker (BullMQ, worker role) ── drains outbox ──▶ resolves device_tokens(user) ──▶ expo-server-sdk chunks ──▶ Expo Push
   ◀── tickets + receipts (DeviceNotRegistered → revoke token; MessageRateExceeded → backoff)
Expo Push ──▶ FCM / APNs ──▶ device ──▶ tap → data.url → linking handler → screen
```

Design details:
- **Table `device_tokens`** (migration): `id`, `user_id` (nullable for future anonymous promos; v1 always set), `expo_push_token` unique, `platform` (`ios|android`), `device_id` (install id), `app_version`, `locale`, `last_seen_at`, `revoked_at`, timestamps. Index on `user_id`.
- **Registration**: after login and after permission grant, and on every cold start if `last_seen_at` > 24h (upsert). Token refresh: `expo-notifications` emits a new token on change → upsert; the old token is revoked when Expo reports it invalid.
- **Multiple devices**: one row per token; a user with phone + tablet gets both. Sending resolves all unrevoked tokens for the user.
- **Logout**: app calls `DELETE /notifications/devices/:token` before clearing storage; server also revokes all tokens for the session's device on `logout-all` and on password reset (security).
- **Invalid tokens**: receipts with `DeviceNotRegistered` → `revoked_at = now`; three consecutive send errors → revoke.
- **Preferences**: transactional (order confirmed/paid/shipped/delivered/cancelled/refund) sent whenever a token exists — these are service messages; promotional pushes require `customer_preferences.notification_push=true` **and** `marketing_email`-equivalent consent (new `marketing_push` boolean) and respect quiet hours (22:00–08:00 IST) via delayed jobs. Android channels: `orders` (high), `promotions` (default). iOS: request permission after first order or from settings, never on first launch.
- **Payload**: `{ title, body, data: { url: 'https://www.khilonajunction.com/account/orders/<id>', type } }` — the URL is the same one the web would use, so the linking table (§11) handles it.
- **Existing outbox** `push_notifications` (user_id, title, body, data, status, attempts, sent_at, last_error) is reused as-is; the worker is the missing piece.
- **Rate/abuse**: worker batches 100 per Expo request, retries with exponential backoff, dead-letters after 5 attempts; per-user cap for promos (≤ 2/day).

---

## 11. Deep links (Android App Links + iOS Universal Links)

Verified storefront routes (App Router) and their mobile targets. Note the real product path is `/products/[slug]`, not `/product/`.

| Web URL (www.khilonajunction.com) | Mobile route | Notes |
|---|---|---|
| `/products/{slug}` | `products/[slug]` | primary product link |
| `/categories/{slug}` | `categories/[slug]` | |
| `/categories/{slug}/{sub}` | `categories/[slug]/[sub]` | subcategory path (301 from `?subcategory=` on web) |
| `/category/{slug}` (legacy 301) | → `categories/[slug]` | mapped in app too |
| `/brands/{slug}` | `brands/[slug]` | |
| `/collections/{slug}` | `collections/[slug]` | **promotions land here** (e.g. `best-sellers`, `new-arrivals`, `gift-ideas`) or on CMS pages |
| `/explore/{type}/{slug}` (`age`, `budget`, interests…) | `explore/[type]/[slug]` | |
| `/search?q=` | `(tabs)/search?q=` | |
| `/pages/{slug}`, `/policies/{slug}` | `pages/[slug]`, `policies/[slug]` | CMS |
| `/account/orders`, `/account/orders/{id}` | `account/orders`, `account/orders/[id]` | requires auth → login then continue |
| `/wishlist`, `/cart` | tabs | |
| `/track-order` | `account/orders` or guest track screen | |
| `/checkout/*`, `/auth/*`, `/login`, `/register`, `/api/*`, `/sitemap*`, `/feed/*`, `/preview/*` | **excluded** | never deep-link into payment or auth callbacks |

There is no `/promotions/*` web route; promotions are surfaced as collections, CMS pages and banners, so the association files do not claim such a path. If a promotions route is added to web later, both files and the app map get one more row.

**Association files (served by `apps/web/public/.well-known/`, static, no redirect, correct content type):**
- `assetlinks.json`: `[{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: "<applicationId>", sha256_cert_fingerprints: ["<EAS upload/app-signing SHA-256>"] } }]` — Play App Signing fingerprint, not the upload key.
- `apple-app-site-association` (JSON, no extension, `Content-Type: application/json`): `{ applinks: { details: [{ appIDs: ["<TEAMID>.<bundleId>"], components: [ { "/": "/products/*" }, { "/": "/categories/*" }, { "/": "/brands/*" }, { "/": "/collections/*" }, { "/": "/explore/*" }, { "/": "/search", "?": { "q": "*" } }, { "/": "/account/orders/*" }, { "/": "/pages/*" }, { "/": "/policies/*" }, { "/": "/checkout/*", "exclude": true }, { "/": "/auth/*", "exclude": true }, { "/": "/api/*", "exclude": true } ] }] }, webcredentials: { apps: [...] } }`.
- Vercel: add `headers()` entry in `next.config.ts` for `/.well-known/apple-app-site-association` → `application/json`. Both files must be reachable over HTTPS without redirects on `www.khilonajunction.com` (and on the apex if it also serves content).

**App side:** `expo-router` handles URL → route; a `routes.ts` map validates the path against the table above (allowlist), rejects anything else, and for auth-required targets stores the intended route, shows login, then continues. Custom scheme `khilonajunction://` is registered for notification taps and in-app fallback but is never used in marketing links.

---

## 12. Performance architecture

Reference device: mid-range Android (₹12–18k class, 4–6 GB RAM) on throttled 4G (10 Mbps down, 150 ms RTT); iPhone 12/13 baseline. Targets are P75 unless noted.

| Metric | Target | How measured |
|---|---|---|
| Cold start → interactive home (cached) | ≤ 2.0 s Android / ≤ 1.5 s iOS | Sentry App Start (cold) + custom mark `home.interactive`; Android `adb shell am start -W`; Xcode Instruments App Launch |
| Warm start | ≤ 0.8 s | Sentry App Start (warm) |
| Screen navigation (tap → skeleton / → content) | ≤ 150 ms / ≤ 1.2 s | custom transaction per route (`navigation.<route>`), Sentry Routing instrumentation |
| Product list rendering | first 12 cards ≤ 500 ms after data; scroll ≥ 55 fps, frozen frames < 0.5 % | Sentry slow/frozen frames; FlashList `onBlankArea`; Perfetto/Android Studio profiler spot checks |
| Image loading | card image ≤ 600 ms P75 on 4G; avg card image ≤ 35 KB; gallery ≤ 250 KB | expo-image `onLoadEnd` timing sampled to analytics; unit test on variant picker |
| API latency (client-observed) | cached GET ≤ 300 ms, uncached ≤ 900 ms, checkout/payment ≤ 2.5 s | HTTP breadcrumb durations aggregated in Sentry; server has `PerformanceMetricsInterceptor` |
| Memory | ≤ 250 MB steady on PDP; no growth > 30 MB over a 10-min browse | Android Studio Memory Profiler, Xcode Memory Graph, Sentry OOM/ANR |
| JS bundle | ≤ 3.5 MB Hermes bytecode (Android), TTI script ≤ 250 ms | `expo export` + `source-map-explorer`; CI budget check fails PR on +10 % |
| Unnecessary renders | product card ≤ 1 render per data change; list re-render on filter change only | `why-did-you-render` in dev; React DevTools Profiler; a render-count test on `ProductCard` |
| Requests per screen | Home ≤ 3 above the fold; PDP ≤ 2; list page change = 1 | network breadcrumbs; msw test asserting call counts |

Engineering rules: all lists virtualized (FlashList, `estimatedItemSize`, `keyExtractor=id`, memoized cards with primitive props), no inline object props in list rows, heavy screens lazy (`React.lazy` per feature route), `staleTime` per §7, prefetch PDP on card press-in, image priorities, Reanimated for gestures (UI thread), JS thread free of JSON parsing > 100 KB (server pagination already caps at 100).

---

## 13. Offline and network behaviour

| Situation | Behaviour |
|---|---|
| Offline startup | render from persisted query cache (home, categories, last product lists/PDPs, orders list) with a top banner "You're offline"; auth state from SecureStore snapshot; refresh deferred |
| Temporary loss | `NetInfo` → pause polling and background refetch; queries resume with `refetchOnReconnect`; in-flight mutations fail fast with a retry action |
| API timeout | 10 s default, 25 s for `/checkout/*` and `/payments/*` (matches the web proxy budget); user sees "taking longer than usual" at 5 s, error + retry at timeout |
| Retry policy | automatic: GET/HEAD (3×, exponential 300 ms → 2.4 s, jitter), `POST /checkout/orders` with the same idempotency key (3×), verify polling; never automatic: `/payments/session`, `/cart/*` writes, address create, reviews |
| Stale product data | cards/PDP may render from cache with a "prices updated" refetch on focus; **cart and checkout always refetch** (`staleTime 0`) and `validate` re-prices before order creation; a changed price or stock is shown as a diff before the user can pay |
| Cart mutations offline | not queued; button shows "No connection" and the item is not added (no false success). Wishlist toggle is optimistic with rollback because it is harmless |
| Checkout offline | Place Order disabled; if the connection drops after step 2 (§9) the app resumes from the saved `orderId` on reconnect and calls status/verify, never creates a second order |
| Payment | as §9; no optimistic success ever |
| Push receipt offline | inbox refetch on reconnect |

---

## 14. Security model

| Area | Design |
|---|---|
| Token storage | SecureStore only; `WHEN_UNLOCKED_THIS_DEVICE_ONLY` (no iCloud Keychain sync); wiped on logout, refresh failure, and `password-changed`; access token additionally in memory only |
| Secrets | none in the bundle: CI grep for `SECRET|PASSWORD|PRIVATE|sk_|CASHFREE_SECRET` under `apps/mobile` fails the build; `EXPO_PUBLIC_*` reviewed in PR; EAS Secrets for `SENTRY_AUTH_TOKEN` and signing only |
| API authentication | bearer transport (§5/§6); `credentials:'omit'`; no cookie library; TLS only |
| Authorization | unchanged server-side ownership checks (`assertOrderAccess`, address/user scoping, RBAC); the app never assumes ownership from local state |
| Deep links | allowlisted route map; parameters treated as untrusted (slug regex `^[a-z0-9-]+$`, uuid for order ids); auth-gated routes go through login; no `WebView` navigation from links; custom scheme not used for marketing |
| Logging | Sentry `beforeSend`/`beforeBreadcrumb` strip `Authorization`, cookies, tokens, email, phone, address fields, OTP codes; HTTP breadcrumbs keep method/path/status/duration only; `console.*` stripped in production builds |
| Analytics | event schema allowlist: ids (product/order/category), amounts, counts, screen names; never email/phone/address/coupon codes/free text; user id hashed server-side if ever needed |
| Screenshots / background | payment result and OTP screens set `FLAG_SECURE` (Android) and blur on `AppState` background (iOS privacy overlay) — optional but cheap; the Cashfree SDK screens are its own responsibility |
| Clipboard | never write tokens; coupon code copy is fine |
| Network security | Android `usesCleartextTraffic=false`; iOS ATS default; certificate pinning **not** in v1 (Railway/Cloudflare rotate certs; a pin outage would brick payments) — revisit with a remote-config kill switch if fraud demands it |
| Sensitive data at rest | orders/addresses only in the query cache (MMKV, app-private storage); cache cleared on logout; no SQLite copies of PII |
| Device integrity | Play Integrity / App Attest designed as a later hook on `/payments/session` (server-verified nonce); not v1 |
| Rate limits | server: authenticated throttle keyed by user id (§18 P1-4); client: debounce search, dedupe events |
| Versions | `min_supported_build` from `/settings/public` → forced-update screen; OTA (EAS Update) only for JS, same runtime version |

---

## 15. Testing strategy

| Layer | Tooling | Scope (priority order: login → browsing → search → cart → checkout → payment → orders) |
|---|---|---|
| Unit | jest-expo, `@testing-library/react-native` | money/format/age utils; image variant picker (every dp×ratio case); query-key builders; API client (timeout, abort, retry matrix, 401→refresh→replay, error normalization, no-retry for payments); token store (atomic write order, clear); guest-id lifecycle; deep-link parser (allowlist + rejection); checkout/payment state machine transitions; render-count test on `ProductCard` |
| Integration (in-process) | msw (node) + RNTL | OTP login → session restore → expired access → silent refresh → logout; register + cart/wishlist merge; category paging (no duplicates, abort on filter change); search debounce/abort; cart add/update/coupon error surfaces; checkout validate → order (same key on retry) → session → verify states: captured / pending×10 / failed / closed / already-paid / stock-gone-on-retry / offline mid-flow; orders list + detail + cancel; notification token register/unregister |
| Contract | Vitest in `apps/api` + a mobile CI job | decode live/OpenAPI sample responses with the Zod schemas the app uses; fails when the API drifts |
| Backend (new specs) | Vitest | transport-aware issuance and refresh (§6.5); device tokens + push worker; native OAuth verification; media resolver variants; throttle keying |
| E2E | Maestro on an EAS development build (Android emulator in GitHub Actions; iOS simulator on a macOS runner or EAS Workflows) against the **staging** API + Cashfree **sandbox** | 10-step journey (open → login → category → search → PDP → add to cart → checkout → pay (sandbox success) → confirmation → order history); failure matrix: sandbox decline, user cancels SDK, airplane mode during verify, duplicate Pay taps, empty cart, out-of-stock variant, expired coupon, expired session mid-checkout |
| Manual | device lab | Android 10–15 small/large + Go edition; iOS 16–18 SE/Pro Max; dynamic type; VoiceOver/TalkBack on PDP + checkout; slow-network throttling |
| Non-functional | see §12 | perf budgets in CI (bundle), Sentry vitals dashboards |

---

## 16. CI/CD

Reuses the existing Turbo-driven `ci.yml` and adds mobile-specific jobs.

| Stage | Where | What |
|---|---|---|
| PR checks | `ci.yml` (existing `lint-and-test`) | `pnpm typecheck / lint / test / build` now include `apps/mobile` (jest + `expo export` bundle + size budget); `expo-doctor`; secret grep |
| Contract | `quality-gate.yml` (existing) | add mobile Zod contract job |
| Preview build | new `mobile-build.yml`, on PR label `mobile-build` or manual | `eas build --profile preview --platform all --non-interactive` → internal distribution link + QR posted to the PR |
| Staging release | on merge to `main` | `eas build --profile production` (no submit) + `eas update --channel staging` for JS-only changes; Maestro E2E against staging API |
| Production release | `mobile-submit.yml`, `workflow_dispatch`, GitHub Environment `production` with required reviewer (you) | `eas submit` to TestFlight / Play internal track; staged rollout promoted manually; `eas update --channel production` for hotfixes with the same runtime version |
| Rollback | EAS Update `republish` previous group; store rollback via halted rollout | documented in `apps/mobile/README.md` |

Environments: **development** (dev client → local API `http://<lan-ip>:3001/v1` or staging), **staging** (Railway staging API + Cashfree sandbox + Expo channel `staging`), **production** (prod API, Cashfree production, channel `production`). Each EAS profile sets `EXPO_PUBLIC_*`; bundle ids differ by suffix in non-production (`.dev`, `.staging`) so all three can coexist on one device. Native builds run only on EAS; GitHub runners never need Xcode/Android SDK except for the Maestro job.

---

## 17. Environment strategy (names only)

| Class | Variables | Mobile access |
|---|---|---|
| **PUBLIC MOBILE CONFIG** (`EXPO_PUBLIC_*`, baked into the bundle, assumed extractable) | `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WEB_URL`, `EXPO_PUBLIC_ENV`, `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_R2_HOSTNAME`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`, `EXPO_PUBLIC_EAS_PROJECT_ID` | **allowed** — the only variables the app reads |
| **BUILD-TIME CONFIG** (EAS Secrets / GitHub Environments, never in the bundle) | `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `EXPO_TOKEN`, Apple App Store Connect API key, Google Play service-account JSON, Android keystore (EAS-managed), `APPLE_TEAM_ID` | build pipeline only |
| **SERVER CONFIG** (API, non-secret) | `NODE_ENV`, `API_URL`, `API_PORT`, `CORS_ORIGINS`, `CORS_VERCEL_SCOPE`, `COOKIE_DOMAIN`, `WEB_APP_URL`, `ADMIN_APP_URL`, `CASHFREE_ENV`, `MEILISEARCH_HOST`, `SEARCH_ENABLED`, `QUEUE_*`, `THROTTLE_*`, `HTTP_REQUEST_TIMEOUT_MS`, `DATABASE_POOL_MAX`, `R2_PUBLIC_URL`, `RESEND_FROM_EMAIL`, `SHIPROCKET_PICKUP_*`, `AI_*`, `OAUTH_REDIRECT_BASE_URL`, `CAPTCHA_PROVIDER`, `CAPTCHA_SITE_KEY`, `OPS_ENVIRONMENT`, new: `OAUTH_GOOGLE_IOS_CLIENT_ID`, `OAUTH_GOOGLE_ANDROID_CLIENT_ID`, `OAUTH_APPLE_BUNDLE_ID`, `MOBILE_MIN_SUPPORTED_BUILD` | never read by the app |
| **SERVER SECRET** | `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ADMIN_SECRET`, `ADMIN_ENCRYPTION_KEY`, `FIELD_ENCRYPTION_KEY`, `API_SIGNING_SECRET`, `ADMIN_BOOTSTRAP_TOKEN`, `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_WEBHOOK_SECRET`, `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_WEBHOOK_SECRET`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `MEILISEARCH_API_KEY`/`MEILI_MASTER_KEY`, `RESEND_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`/`GOOGLE_API_KEY`, `OAUTH_*_CLIENT_SECRET`, `CAPTCHA_SECRET_KEY`, `VIRUS_SCAN_CLOUD_API_KEY`, `SENTRY_DSN` (server), `OPS_ALERT_WEBHOOK_URL`, `SECURITY_*_WEBHOOK_URL`, `OTEL_EXPORTER_OTLP_ENDPOINT`, Vercel/Railway tokens | never |

`CORS_ORIGINS` is unchanged: native requests carry no `Origin`. The API's `assertProductionConfig` gains no new fatal checks; a warning if `MOBILE_MIN_SUPPORTED_BUILD` is unset is enough.

---

## 18. Backend changes (design only; nothing implemented)

| # | Pri | Change | File / module | Reason | Security impact | Web compat | Migration | Tests |
|---|---|---|---|---|---|---|---|---|
| P0-1 | P0 | Transport-aware session issuance + refresh enforcement (§6) | `auth.controller.ts`, `auth.service.ts` (`issueSession`, `refresh`), `auth.repository.ts`, `database/src/schema/auth.ts` (`sessions.transport`, `sessions.client_platform`) | mobile must never receive cookies; guards unchanged | positive: closes cookie-planting cross-flow; CSRF guard untouched | none — default `cookie` preserves current behaviour | yes, additive (`0075_session_transport.sql`, default value, no backfill needed) | `auth-transport.spec.ts`: no Set-Cookie for bearer; cookie path unchanged; refresh transport mismatch rejected; sessions list shows platform |
| P0-2 | P0 | Image variants in storefront views (§8) | `pim/media-resolver.service.ts`, `catalog.repository.ts` (`SearchView.thumbnail`), `packages/types/src/product-view.ts`, `pim.ts` (`ProductMedia.variants`, `blurHash`, `width`, `height`) | app cannot use Next image optimizer | none | additive optional fields; web ignores | no | `media-resolver.spec.ts` (variants present / legacy fallback), snapshot of `SearchView` |
| P0-3 | P0 | `device_tokens` table + `POST/DELETE /notifications/devices` + revoke on logout-all/password reset | `database/src/schema/notifications-queue.ts`, `notifications.controller.ts`, `notifications.repository.ts`, `auth.service.ts` (hooks) | push delivery target | tokens bound to user; revoke on session events | none | yes (`0076_device_tokens.sql`) | controller/service specs, revoke-on-logout spec |
| P0-4 | P0 | Push sender worker draining `push_notifications` via `expo-server-sdk`; wire order/payment/shipment events | new `notifications/push-sender.service.ts`, `notification-dispatch.service.ts`, `order-notification.service.ts`, `queue` constants | deliver pushes | receipts handling prevents sending to stale tokens | none | no (outbox exists) | worker spec with mocked Expo SDK (tickets, receipts, DeviceNotRegistered, backoff) |
| P0-5 | P0 | `.well-known/assetlinks.json` + `apple-app-site-association` + header rule | `apps/web/public/.well-known/*`, `apps/web/next.config.ts` `headers()` | app links | files are public by design; contain package/bundle ids and cert fingerprint only | none (static files) | no | `seo-validate`-style check that both URLs return 200 + correct type |
| P1-1 | P1 | Native OAuth exchange `POST /auth/oauth/:provider/native {idToken}` (Google, Apple) | `auth.controller.ts`, `security/engines/oauth-engine.service.ts`, `env.schema.ts` (client ids) | in-app sign-in | verify signature/`aud`/`exp`/`iss` server-side; rate-limited 20/min | none | no | JWKS-mocked spec per provider |
| P1-2 | P1 | Channel/source attribution from `X-Client-Platform` (enum-validated) into `orders.channel`, search `source`, analytics `source` | `current-user.decorator.ts` (new `ClientPlatform`), `checkout.service.ts` (`channel`), `search.controller.ts`, `analytics.controller.ts` | reporting | none (metadata only, never used by guards) | web stays `web` | no | decorator spec |
| P1-3 | P1 | Shipment fields already in customer order detail (verified: `awbCode`, `courierName`, `trackingUrl`, `status`) — **no change needed**; add `estimatedDeliveryDate` if available from Shiprocket | `orders.service.ts` | tracking UI | none | none | no | existing spec |
| P1-4 | P1 | Throttler keyed by user id for bearer-authenticated requests; per-route class limits | `common/guards/app-throttler.guard.ts` (`getTracker`), `env.schema.ts` | carrier CGNAT false 429s | keep IP keying for anonymous; no loosening for auth endpoints | none | no | `redis-throttler-storage.spec.ts` + tracker spec |
| P1-5 | P1 | `MOBILE_MIN_SUPPORTED_BUILD` in `/settings/public` | `settings.service.ts`, `env.schema.ts` | forced update | none | additive field | no | settings spec |
| P2-1 | P2 | `marketing_push` preference + quiet-hours in dispatch | `customer_preferences`, `notification-dispatch.service.ts` | promo consent | consent enforcement | additive | yes (`0077`) | dispatch spec |
| P2-2 | P2 | Omit `order_meta.return_url` for bearer sessions | `payments.service.ts` | cleanliness | none | none | no | payment-flow spec |
| P2-3 | P2 | Optional refresh-token binding to `device_id` for bearer sessions | `auth.service.ts` | exfiltration mitigation | positive; risk of false logouts on device id change → behind flag | none | no (column exists: `device_fingerprint`) | spec |
| P3-1 | P3 | OpenAPI JSON artifact in CI for mobile contract tests | `apps/api/scripts/quality/*` | drift detection | none | none | no | CI job |
| P3-2 | P3 | Fix reset-password email link target (`/v1/auth/reset-password` GET does not exist; web page is `/reset-password`) | `auth.helpers.ts` | pre-existing web defect found during audit | none | improves web | no | spec |
| P3-3 | P3 | Play Integrity / App Attest nonce on `/payments/session` | `payments.controller.ts` | fraud | positive | none | no | spec |

---

## 19. Dependency audit (mobile)

| Package | Why needed | Alternatives | Maintenance risk | Bundle impact | Production suitability |
|---|---|---|---|---|---|
| `expo` (+ `expo-dev-client`, `expo-updates`, `expo-constants`, `expo-application`, `expo-font`, `expo-splash-screen`, `expo-linking`, `expo-status-bar`, `expo-haptics`) | managed native toolchain, OTA, config plugins | bare RN CLI (more native maintenance) | low (Expo, SDK cadence 2–3/yr) | core | yes |
| `react-native`, `react` (Expo-pinned) | runtime | — | low | core | yes |
| `expo-router` | typed file routing = web URL parity | React Navigation directly (expo-router is built on it) | low | small on top of RN Navigation | yes |
| `react-native-screens`, `react-native-safe-area-context`, `react-native-gesture-handler`, `react-native-reanimated` | native navigation containers, safe areas, gestures, UI-thread animation | none realistic | low (Software Mansion) | ~400 KB JS combined | yes |
| `@tanstack/react-query` v5 (+ `@tanstack/query-async-storage-persister` with MMKV adapter) | server state, caching, retries, infinite queries; parity with web | SWR (weaker mutations), RTK Query (drags Redux) | low | ~45 KB | yes |
| `zustand` | 3 small client stores | Jotai, Context | low | ~3 KB | yes |
| `zod` + `@repo/types` | contract validation, forms | valibot (smaller, but types package is Zod) | low | ~50 KB (already shared) | yes |
| `react-hook-form` + `@hookform/resolvers` | forms (address, auth); parity with web | Formik (heavier), manual | low | ~25 KB | yes |
| `expo-secure-store` | Keychain/Keystore | `react-native-keychain` (more options, more native surface) | low | native | yes |
| `react-native-mmkv` | fast persisted query cache + prefs | AsyncStorage (slower, unencrypted anyway) | low (Marc Rousavy) | native | yes; dev-client only |
| `@shopify/flash-list` v2 | virtualized grids at 5k+ items | RN `FlatList` (fewer optimisations), Legend List | low (Shopify) | ~30 KB | yes |
| `expo-image` | disk cache, blurhash, avif/webp, priorities | `react-native-fast-image` (unmaintained) | low | native | yes |
| `@gorhom/bottom-sheet` | filters, variant picker, coupon sheet | build on Reanimated (weeks), RN Modal (non-native feel) | medium (single maintainer, widely used) | ~40 KB | yes |
| `react-native-cashfree-pg-sdk` (Cashfree official) | native payment UI incl. UPI intent | Cashfree WebView (prohibited); Razorpay (different gateway) | medium: version pinned to Cashfree's release cadence; **verify Expo config plugin/prebuild support at Phase 2 before anything else** | native | yes (official) |
| `expo-notifications` (+ server `expo-server-sdk`) | push token + handling on both OSes | `@react-native-firebase/messaging` + APNs setup (more native config, Firebase dependency) | low | native | yes; Expo handles FCM/APNs credentials |
| `@react-native-community/netinfo` | connectivity awareness | expo-network (less event support) | low | small | yes |
| `@sentry/react-native` (+ `sentry-expo` config plugin path via `@sentry/react-native/expo`) | crashes, ANR, vitals, breadcrumbs, source maps | Bugsnag, Firebase Crashlytics (no JS-first tracing) | low | ~250 KB | yes |
| `expo-auth-session`/`@react-native-google-signin/google-signin` + `expo-apple-authentication` | native OAuth (P1) | web redirect via browser (worse UX) | low–medium | native | yes |
| `expo-file-system` + `expo-sharing` | invoice PDF download/share | none | low | native | yes |
| `expo-image-picker` | review photo upload (Phase 15) | camera roll libs | low | native | yes |
| Dev/test: `jest-expo`, `@testing-library/react-native`, `msw`, `maestro` (CLI, not a dep), `eslint-config-expo`, `typescript`, `@repo/config` | tests/lint | — | low | dev only | — |

Explicitly rejected: Redux/RTK, NativeWind/Tailwind-RN (tokens suffice; avoids a second styling runtime and web coupling), Firebase client SDK (Expo push covers it; Crashlytics not needed with Sentry), Lottie (mascot as static/SVG first), `react-native-webview` (only if a CMS page truly needs HTML; sanitized native rendering preferred), `axios` (fetch + tiny wrapper is enough), `moment`/`dayjs` (Intl + small helpers), any analytics vendor SDK in v1.

---

## 20. Final architecture decision

### ARCHITECTURE APPROVAL CHECKLIST

**Already approved by you (Phase 0 review)**
- [x] Same monorepo/repo; `apps/mobile`; backend + Postgres/Drizzle remain the only source of truth; no second DB/backend
- [x] React Native + Expo, Expo Router, TanStack Query, minimal Zustand, expo-secure-store, expo-image, virtualized lists
- [x] Native Cashfree integration; Sentry-class crash monitoring; Expo push; App/Universal Links; DAM image variants; mobile OAuth where required

**Requires your approval now**
- [ ] **A1. Authentication transport model (§5, §6):** transport declared at issuance via `X-Auth-Transport: bearer`, recorded on `sessions.transport`, refresh enforces the session's transport; CSRF guard unchanged; `X-Client-Platform` is metadata only
- [ ] **A2. Backend change list (§18)** as scoped, especially P0-1…P0-5 and P1-1 (native OAuth), P1-4 (throttle keying)
- [ ] **A3. Image contract (§8):** `variants` + `blurHash` on `ProductMedia`, `thumbnail{small,medium}` on `SearchView`; fallback to Cloudflare Image Resizing only if production variant coverage is poor
- [ ] **A4. Deep-link path allowlist (§11)** and that promotions map to `/collections/*` and `/pages/*` (no `/promotions` route exists)
- [ ] **A5. Push policy (§10):** transactional pushes without opt-in, promotional only with `marketing_push` consent + quiet hours
- [ ] **A6. Identifiers:** bundle id / applicationId `com.khilonajunction.app` (+ `.dev`/`.staging` suffixes), scheme `khilonajunction`, Expo project name `khilona-junction`
- [ ] **A7. Dependency set (§19)** including `@gorhom/bottom-sheet` and `react-native-mmkv`
- [ ] **A8. Login modes for v1:** email OTP + password (+ Google & Apple in P1)
- [ ] **A9. Environments (§16/§17):** a Railway staging API + Cashfree sandbox is created/confirmed before Phase 12; separate Sentry project for mobile

**Unresolved risks**
1. Cashfree RN SDK ↔ current Expo SDK compatibility (config plugin / prebuild) — verified only at Phase 2 by building a dev client; fallback is manual native config, never WebView.
2. Production variant coverage for legacy `product_images` rows is unknown until queried in staging/prod (read-only check in Phase 3).
3. API region latency from India (prior audit: Railway/Vercel in `iad1`, Redis ~240 ms) bounds the API-latency targets; not a mobile-fixable item.
4. Store accounts, Apple Team ID, Play App Signing fingerprint — needed for §11 files and signing; cannot be created by me.
5. Existing web E2E is smoke-level; the mobile Maestro suite will be the first automated payment-sandbox test in the repo and depends on a stable staging environment.
6. Apple review: account deletion must be reachable in-app (API `POST /users/me/delete-request` exists); Sign in with Apple becomes mandatory the moment Google login ships.

**Assumptions**
- Railway `deploy-api.yml` `staging` environment exists or can be created; Cashfree sandbox credentials are available.
- `R2_PUBLIC_URL` is served via Cloudflare with long cache headers (as the web config comments state).
- Expo SDK current stable at Phase 2 supports React Native New Architecture with all listed libraries (true for the SDK line as of my knowledge; re-verified at init).
- The API's `THROTTLE_LIMIT` default (300/min per IP) is what production runs; P1-4 assumes no stricter DB rules on catalog routes.
- No brand assets beyond those in `apps/web/public/branding` and `docs/06_LOGO_GUIDELINES.md` are required for icons/splash.

### PHASE 1 ARCHITECTURE SCORE: 8 / 10

What keeps it from 10/10:
1. The Cashfree native SDK path is designed from the vendor's contract but not yet proven on an EAS dev build (risk 1) — the single biggest unknown for the P0 checkout flow.
2. Image variant coverage in production data is unverified (risk 2); the fallback (Cloudflare Image Resizing) is an infrastructure change outside the repo.
3. Staging environment and store accounts are assumptions, not facts (risks 3–4); several sequences (push receipts, Universal Link verification) can only be validated end-to-end against real infrastructure.
4. The transport model (§6) is precise and backward-compatible, but its guarantee about refresh-transport enforcement is only as strong as the new tests; it must ship with the spec suite in §18 P0-1 before any mobile login is used in production.

Nothing here requires revisiting an approved decision. Awaiting your approval of items A1–A9 before Phase 2 (project initialization). No implementation will start until then.
