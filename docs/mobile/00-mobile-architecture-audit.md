# Khilona Junction — Mobile App: Repository Audit & Implementation Plan

**Status:** Phase 0 deliverable (historical). The audit below is preserved as written; Phase 2 has since implemented the plan. For the current state see `07-mobile-production-readiness.md`.
**Date:** 2026-09-05
**Scope:** Everything the Android + iOS app needs to know about the existing platform before a single mobile file is created.

> Plain-language summary for a non-mobile reader: the backend you already run is, with a small number of targeted additions, ready to power a real native app. The website's own "front door" for the API (its proxy, cookies, and image resizer) is web-only and must NOT be copied. The app will talk to the NestJS API directly using the same token system the API already exposes. The biggest gaps are things the website never needed: push-notification device registration, deep-link association files, image size variants in API responses, and a mobile-aware cookie/CSRF rule.

---

## 0. Audit method

Every claim below was read from the repository on this date. Where I could not verify something (e.g. live Railway settings, store accounts), I say so. Secret values were never read or printed; only variable names were classified.

---

## 1. Findings by area (the 23 required checks)

### 1.1 Repository structure
- **pnpm 9.15 + Turborepo monorepo**, Node 22. Workspaces: `apps/*`, `packages/*`, `database`.
- `apps/web` (Next.js 15.5 storefront, Vercel), `apps/admin` (Next.js admin, Vercel), `apps/api` (NestJS 10, Railway), `database` (Drizzle ORM schema + 77 SQL migrations, migrate-on-boot), `packages/types` (Zod + TS contracts), `packages/utils`, `packages/ui` (shadcn/Radix, web-only), `packages/config` (ESLint/TS/Tailwind + **design tokens**), `packages/db` (legacy duplicate of `database`).
- `.npmrc` uses `shamefully-hoist=true` and `shell-emulator=true` (Windows path with spaces). Both are compatible with Metro/Expo in a monorepo.
- Git: 477 commits, two remotes (`hubtechpotli/Toy-Junction` drives Railway, `HubtechpotliMain/toys-ecom` drives Vercel).
- **Verdict:** already a monorepo. `apps/mobile` is the correct home. No new repository.

### 1.2 Web application structure
- App Router with route groups `(shop)`, `(account)`, `(auth)`, `(checkout)`, `(content)`. ~75 pages.
- Server state: TanStack Query 5. Client state: Zustand 5 (`cart-store`, `checkout-store`, `wishlist-store`, `compare-store`, `location-store`, `notification-store`, `search-overlay-store`). Forms: react-hook-form + Zod.
- Browser never calls the API directly. It calls `/api/proxy/[...path]`, a Next route that injects the HttpOnly `access_token` cookie as a Bearer header, forwards `guest_id` as `X-Guest-Id`, and performs single-flight refresh on 401. `middleware.ts` mints `guest_id`, silently refreshes on document navigations, and guards `/account`.
- **Verdict:** the proxy/cookie/middleware layer is a web-only adaptation. The mobile app must talk to the API directly with Bearer tokens (see §1.5).

### 1.3 Backend structure
- NestJS 10, global prefix `/v1`, 48 modules, 48 controllers. Global guard chain in order: Redis-backed throttler → DB rate-limit rules → HMAC signed-request (opt-in) → CSRF → customer JWT → admin JWT+session → RBAC permissions → step-up → customer permissions.
- `ValidationPipe({ whitelist, transform, forbidNonWhitelisted })` — **unknown body fields are rejected with 400**. Mobile DTOs must match exactly.
- Uniform response envelope `{ success, data, meta?, error: { code, message, details[] } | null }` defined in `@repo/types` — directly reusable by the app.
- Helmet, CORS allowlist with credentials, request-id, compression, per-request timeout (30s default), graceful shutdown, Swagger at `/v1/docs` (non-prod only).
- BullMQ queues (email, order post-confirm, media variants, search sync) with a separate worker deploy (`railway.worker.json`). Redis with in-memory fallback + circuit breaker.

### 1.4 Database architecture
- PostgreSQL on Railway, Drizzle ORM, 33 schema files, migrations `0000`–`0074`. Key commerce tables: `users`, `refresh_tokens`, `sessions`, `carts/cart_items/saved_items`, `orders` (unique `idempotency_key`, `reservation_expires_at`, `channel`), `order_items`, `payment_transactions`, `payment_logs`, `webhook_events`, `inventory_reservations`, `coupons/coupon_usage`, `addresses`, `customer_preferences` (has `notification_push` flag), `user_notifications` (in-app inbox), `push_notifications` (outbox table, **no device-token table**).
- **Verdict:** no schema duplication needed. One additive migration is required (device tokens, see §F).

### 1.5 Authentication (customer)
- Methods: email+password, **email OTP login/signup** (`/auth/otp/send`, `/auth/otp/verify-login`), magic link, OAuth (Google/Apple/Facebook/GitHub via server-side redirect), forgot/reset password, verify-email.
- Tokens: access JWT (`type:'user'`, **15 min**), opaque refresh token (48 bytes, SHA-256 hashed in DB, **7 days** or **180 days** with rememberMe — OTP/register/magic-link default to 180 days). Rotation on every refresh with a 60s concurrent-replay grace window; reuse outside the window revokes all sessions.
- **Mobile-critical facts:** `/auth/login|register|otp/verify-login|refresh` all **return tokens in the JSON body** (`tokens.accessToken/refreshToken/expiresIn`, `refreshTtlMs`). `/auth/refresh` and `/auth/logout` accept `refreshToken` in the body. Session list/revoke exists (`/auth/sessions`). Bearer auth via `Authorization` header. This is already a mobile-compatible token API.
- **Gotcha (must fix before Phase 5):** every login route ALSO sets `refresh_token` + `csrf_token` cookies. React Native's networking on both platforms persists cookies by default, so the app would start sending the `refresh_token` cookie back, and `CsrfGuard` then demands an `X-CSRF-Token` header on every POST → 403. See §F-1.
- **Gotcha:** OAuth `redirect_uri` is fixed to `OAUTH_REDIRECT_BASE_URL/v1/auth/oauth/:provider/callback` (server). Native Google/Apple sign-in requires a small additive change (§F-5). Apple Sign-In is mandatory on iOS if any third-party login is offered.

### 1.6 API architecture
- REST, URI versioning (`/v1`), `@Public()` / `@OptionalAuth()` / `@AdminOnly()` decorators. Guest identity via `X-Guest-Id` header (any string the client generates). Pagination is page/limit (clamped to max 100, default 20) with `meta`; search uses limit/offset.
- Public catalog responses carry `Cache-Control: public, max-age=30–60, s-maxage=120–300`, so a mobile HTTP cache benefits automatically.

### 1.7 Product / catalog
- Endpoints: `/categories`, `/categories/tree`, `/categories/:slug` (with filters/page/subcategory), `/brands[/:slug]`, `/collections[/:slug]`, `/products` (filters: category, brand, price, age, sort, featured, page/limit), `/products/:slugOrId` → `StorefrontPdpResponse` (variants, images, pricing, inventory, attributes, trust badges, related), `/discovery/:type/:slug[/products]` (age bands, interests…), `/recommendations/:block`, `/content/age-groups`.
- Card shape `SearchView` / `CardView`: `thumbnailUrl`, `pricing{sellingPrice,mrp,compareAtPrice,discountPercent}`, `inStock`, `flags`, rating, ageMin/ageMax.
- **Gap:** responses expose **one URL per image** (`thumbnailUrl`, `ProductMedia.url`). The DAM already generates 150/320/640/1280 + webp/avif variants in R2 (`media-processing.service.ts`) but the storefront views do not surface them; the website relies on Next's `/_next/image` optimizer, which the app cannot use. Without §F-2 the app would download full-size originals into 2-column grids.

### 1.8 Cart
- Server-authoritative DB cart keyed by user or `X-Guest-Id`. Routes: `GET /cart`, `GET /cart/preview?couponCode&pincode&giftWrap&buyNowVariantId&buyNowQuantity`, `POST /cart/items`, `PATCH/DELETE /cart/items/:id`, save-for-later, `POST/DELETE /cart/coupon`, `PATCH /cart/meta`, `POST /cart/merge` (guest → user on login).
- Totals (subtotal, coupon discount, shipping by pincode, tax/GST, grand total) computed server-side in `buildTotals`; invalid coupons contribute 0 with a reason string. **Reusable as-is.**

### 1.9 Checkout
- `POST /checkout/validate` (re-prices, stock-checks, delivery estimate) → `POST /checkout/orders` with **client-generated UUID `idempotencyKey`** (unique column + re-check inside the transaction) creates a `pending` order and a **30-minute inventory reservation** → payment (§1.10) or `POST /checkout/orders/:id/confirm-cod` (gated by `cod_enabled` feature flag). `GET /checkout/orders/:id/status`, `GET /checkout/pincode/:pin`. Guest checkout requires `guestEmail`.
- Fraud/velocity checks on checkout, coupon and payment. **Reusable as-is;** the idempotency key is the duplicate-tap defence the app must use.

### 1.10 Cashfree payment flow
- Server-to-server Cashfree PG REST (`x-api-version 2023-08-01`), sandbox/production base URL by `CASHFREE_ENV`. `POST /payments/session/:orderId` returns `{ paymentSessionId, cashfreeOrderId, orderId, transactionId, paymentEnv }`. Charge amount comes **only** from the stored order row (an earlier client-controlled re-pricing hole was closed). Retries create a new `cf_<orderNumber>_r<ts>` order and re-reserve stock (`reopenFailedOrder`).
- `GET /payments/verify/:orderId` polls Cashfree, checks amount/currency mismatch, and confirms via `claimPaymentCapture` (atomic conditional UPDATE → webhook and poll cannot double-confirm). Webhook `POST /webhooks/cashfree` verifies HMAC(timestamp+rawBody), rejects >5-minute-old deliveries, stores every event with idempotent `event_id`, handles SUCCESS / FAILED / USER_DROPPED (ignores drops for superseded attempts), and logs refunds. Post-confirm side effects (invoice, email, loyalty) run on a queue.
- Web client: `@cashfreepayments/cashfree-js` modal, then polls verify 10×4s and only routes to "failed" on a definitive backend `failed`; otherwise shows "still confirming".
- **Verdict:** the backend contract is exactly what a mobile client needs. Mobile uses Cashfree's **native React Native SDK** (`react-native-cashfree-pg-sdk`) with the same `paymentSessionId`, then the same verify-poll + webhook truth. Requires an Expo dev client / EAS build (native module) — not Expo Go.

### 1.11 Orders
- Customer: `GET /orders?page&limit&status&search&sort`, `GET /orders/:id` (items + status history), `POST /orders/:id/cancel` (refunds if captured), `POST /orders/:id/reorder`, `GET /orders/:id/invoice` (PDF bytes), public `POST /orders/track` (5/min). Returns: `/returns/*` with eligibility. Shipment tracking is admin-only via Shiprocket (`/shipping/track/:awb` is `@AdminOnly`); customer-visible tracking must come from the order detail/shipment fields — verify in Phase 14 whether `getOrderDetail` includes AWB/tracking URL; if not, that is a small additive change (§F-7).

### 1.12 Coupons
- `POST /coupons/validate` and `POST /marketing/coupons/validate` (public), applied through `POST /cart/coupon`. Usage recorded once per order only after payment confirmation. Promotions: `/marketing/promotions/active`. **Reusable as-is.**

### 1.13 Search
- Meilisearch. `GET /search?q&categoryId&brandId&brand&minPrice&maxPrice&ageMin&ageMax&age&minRating&inStock&sort&limit&offset` (cached 30s, facets category/brand/price), `/search/suggestions?q&limit`, `/search/trending`, `POST /search/click`, `/search/health`. Synonyms/stop-words/rules managed in admin. Falls back when search is disabled. **Reusable as-is.** Source tag is hard-coded `'web'` in the controller — a `source` from `X-Client-Platform` would improve search analytics (optional, §F-8).

### 1.14 Media / image delivery
- Cloudflare R2 with public URL (`R2_PUBLIC_URL`), `sharp` variant generation on a queue (thumbnail 150, small 320, medium 640, large 1280, webp/avif 1280). Presigned direct uploads (customer review images via `/customer-media/review-presign`, non-SVG only). Web resizes via Next image optimizer with 31-day cache.
- **Gap:** see §1.7 / §F-2.

### 1.15 Caching
- Redis (ioredis) with circuit breaker + memory fallback; L1 in-process catalog cache with single-flight (`catalog-cache.service.ts`); search cache; homepage cache 60s; HTTP `Cache-Control` on public GETs; Next ISR/data-cache on web. Memory note from prior sessions: Redis is ~240ms from the API region, which is why L1 exists.

### 1.16 Existing performance architecture
- API: L1+L2 caching, `clampLimit` on all lists, pagination fix for `/products`, compression, request timeout, queue offload of heavy work, indexes (migration 0073 etc.). Web: dynamic imports, lazy sections, image sizing presets, ISR 60s homepage, `staleTimes`, LHCI budgets (`performance-budgets.ts`).
- Mobile relevance: the API side transfers directly. Web bundle tricks do not.

### 1.17 Security
- Strong baseline: bcrypt-12, lockout, refresh rotation/reuse detection, per-device sessions, admin/customer JWT secrets separated and asserted at boot, Redis-counted throttling (300/min per IP default; auth 5–10/min), DB rate-limit rules, `trust proxy 1`, HMAC webhooks with replay window, raw-body verification, RBAC fail-closed, CSRF double-submit for cookie sessions, image host allowlist (SSRF fix), production config guard, secrets never in client bundles.
- **Mobile-relevant risks:** (a) IP-keyed throttling on Indian carrier CGNAT (thousands of users can share one IP); (b) cookie/CSRF interaction (§F-1); (c) `NEXT_PUBLIC_GTM_ID` default is hard-coded in `layout.tsx` (web hygiene, not a secret).

### 1.18 Testing
- API: 73 Vitest specs (unit + DB-backed integration in CI with Postgres/Redis services), incl. payment-flow, webhook identity, inventory locking, order lifecycle, coupon engine, auth. Web: 15 unit specs + Playwright (`storefront`, `purchase-journey`, `a11y`, `visual`), smoke-depth, gated on `WEB_URL`. Database: 8 specs. Admin: 4 node tests + Playwright login/catalog.
- No mobile tests exist (expected).

### 1.19 CI/CD
- `ci.yml`: typecheck → lint → test → build, then API integration job. `quality-gate.yml`: coverage/contract/OWASP gate + sharded e2e. `deploy-api.yml` (Railway CLI or GitHub-connected auto-deploy with "wait for CI"), `deploy-web.yml` / `deploy-admin.yml` (Vercel CLI or deploy hook), `deploy-rollback.yml`, `ops-backup.yml` (nightly pg_dump), `security-owasp.yml`.
- **Important:** `pnpm typecheck/lint/test/build` run via Turbo across all workspaces. Adding `apps/mobile` will automatically include it in these jobs — its scripts must be fast and must not require a native toolchain in CI.

### 1.20 Environment configuration
- API env is Zod-validated (`env.schema.ts`, 90+ keys) with production assertions. Web uses only 7 `NEXT_PUBLIC_*` keys. Classification in §H.

### 1.21 Existing design system
- Tokens in `packages/config/tokens/*` (plain TypeScript, framework-neutral): brand scales `joy` (orange primary), `trust` (navy), `spark` (Khilona Yellow `#FFD400`), `wonder` (violet), semantic success/warning/danger/info, typography scale (`display-xl`… `product-name`, `price`, `discount`), spacing, radius, shadows, motion, z-index, breakpoints, marketplace tokens; a contrast test exists. Fonts: Inter (body), Manrope, Roboto, Cormorant Garamond (display) via `next/font`. Component library `packages/ui` is Radix/Tailwind → **not** usable in React Native, but its patterns (product card, category card, section header, empty states, rating stars, mascot) define the look to reproduce. Brand docs `docs/02_BRAND_GUIDELINES.md` … `16_ACCESSIBILITY_SYSTEM.md`, `07_MASCOT_GUIDELINES.md`, `08_MOTION_SYSTEM.md`.
- **Verdict:** the app can import the token package directly (colors, spacing, radii, type scale) and must re-implement components natively.

### 1.22 Existing analytics
- Web: Google Tag Manager (`NEXT_PUBLIC_GTM_ID`) with a cookie-consent banner; banner impressions/clicks to `/banners/items/:id/{impression,click}`; search clicks to `/search/click`; `POST /analytics/events` + `/analytics/events/batch` (public, idempotent via `analytics_event_idempotency`) exist server-side and are used lightly by the web. Backend also records purchases from `confirmPaidOrder`.
- **Verdict:** the app should send first-party events to `/analytics/events/batch` (already idempotent, batched, and owned by you) and add a product analytics SDK only if you decide you want funnels in a vendor tool.

### 1.23 Existing notification capability
- Email via Resend + BullMQ (order confirmed/shipped/delivered/payment failed/password changed). In-app inbox `GET /notifications`, `unread-count`, `stream` (SSE), read/delete. SMS/WhatsApp queue tables exist without senders. Push: `push_notifications` outbox rows are inserted when `customer_preferences.notification_push` is true, but there is **no device-token table and no push sender** — nothing is ever delivered.
- **Verdict:** real push requires §F-3 and §F-4.

---

## A. Current architecture (as-is)

```
                    ┌────────────────────────────┐
  Browser ─────────▶│  apps/web  (Next.js 15)     │   Vercel
                    │  middleware: guest_id,      │
                    │  silent refresh, /account   │
                    │  /api/proxy → Bearer inject │
                    └──────────────┬─────────────┘
                                   │ HTTPS  Bearer + X-Guest-Id
  Admin browser ───▶ apps/admin ───┤
                                   ▼
                    ┌────────────────────────────┐
                    │  apps/api  (NestJS, /v1)    │   Railway (api + worker roles)
                    │  guards: throttle→ratelimit │
                    │  →csrf→jwt→admin→rbac       │
                    │  modules: auth cart checkout│
                    │  payments orders catalog    │
                    │  search cms discovery ...   │
                    └──┬──────┬──────┬──────┬────┘
                       │      │      │      │
              PostgreSQL   Redis   Meili   BullMQ worker
              (Drizzle)   (L2 +   search   (email, post-confirm,
                          throttle)        media variants, index)
                       │
          ┌────────────┼───────────────┬──────────────┐
          ▼            ▼               ▼              ▼
     Cloudflare R2   Cashfree PG     Shiprocket     Resend (email)
     (+sharp variants) (REST + webhook) (REST + webhook)
```

## B. Proposed mobile architecture (to-be)

```
  ┌──────────────────────────── apps/mobile (Expo + React Native + TS) ────────────────────────────┐
  │ expo-router (file routes, typed)   TanStack Query (server state)   Zustand (small client state) │
  │ features/*: auth, home, catalog, search, product, cart, checkout, payments, orders, account,    │
  │             wishlist, notifications, deeplinks, analytics                                       │
  │ core/api: one typed client (fetch + timeout + abort + retry-on-idempotent + 401 single-flight   │
  │           refresh + normalized ApiClientError) ← @repo/types envelope                          │
  │ core/auth: expo-secure-store (access+refresh), session restore, logout, expired handling       │
  │ core/ui: native design system built from @repo/config/tokens                                  │
  │ core/observability: @sentry/react-native, breadcrumb logger w/ redaction                       │
  │ native: react-native-cashfree-pg-sdk, expo-notifications, expo-image, FlashList              │
  └───────────────────────────┬────────────────────────────────────────────────────────────────────┘
                              │ HTTPS direct to API (NO web proxy, NO cookies)
                              │ Authorization: Bearer <access>, X-Guest-Id, X-Client-Platform: ios|android
                              ▼
                    apps/api (unchanged contracts + small additive changes in §F)
                              │
              ┌───────────────┼──────────────────┐
              ▼               ▼                  ▼
         Cashfree PG     Expo Push Service    Web domain hosts
         (native SDK      (FCM/APNs via       /.well-known/assetlinks.json
          session id)      expo-server-sdk)    /.well-known/apple-app-site-association
```

Key decisions (simple language):
1. **Talk to the API directly.** The website's proxy exists only because browsers need HttpOnly cookies. A phone app stores tokens in the OS keychain instead, so the proxy is unnecessary and would add a Vercel hop to every request.
2. **One database, one backend.** The app is a second client of the same API; every price, stock, coupon and payment result stays server-decided.
3. **Expo with a development build (not Expo Go).** Cashfree's native SDK and push notifications need native code; EAS Build compiles it for you without installing Xcode/Android Studio locally.
4. **Expo Router** for navigation because its file-based routes map cleanly to your web URLs, which makes deep links (`/products/:slug`, `/categories/:slug`, `/search`, `/account/orders/:id`) nearly free.
5. **TanStack Query for server data, Zustand for tiny client state** — the same split the website already uses, so patterns and query keys can be mirrored.

## C. Recommended folder structure

```
apps/mobile/
  app.config.ts                 # Expo config (bundle ids, scheme, plugins, EAS profiles read env)
  eas.json                      # development / preview / production build profiles
  app/                          # expo-router routes (thin: compose feature screens)
    _layout.tsx                 # providers: QueryClient, Auth, Theme, Sentry, Notifications
    (tabs)/_layout.tsx          # bottom tabs: Home, Categories, Search, Cart, Account
    (tabs)/index.tsx            # home
    (tabs)/categories/index.tsx
    (tabs)/search.tsx
    (tabs)/cart.tsx
    (tabs)/account/index.tsx
    products/[slug].tsx
    categories/[slug]/index.tsx
    categories/[slug]/[sub].tsx
    brands/[slug].tsx
    collections/[slug].tsx
    explore/[type]/[slug].tsx   # age bands etc.
    checkout/index.tsx  address.tsx  payment.tsx  result.tsx
    account/orders/index.tsx  account/orders/[id].tsx
    account/addresses.tsx  profile.tsx  wishlist.tsx  notifications.tsx  returns/...
    auth/login.tsx  auth/otp.tsx  auth/register.tsx  auth/forgot.tsx
    +not-found.tsx
  src/
    core/
      api/        client.ts  endpoints.ts  errors.ts  query-client.ts  query-keys.ts
      auth/       token-store.ts (SecureStore)  session.ts  auth-provider.tsx
      config/     env.ts (typed, from EXPO_PUBLIC_* + app.config extra)
      storage/    mmkv.ts (non-secret cache), persist-query.ts
      observability/ sentry.ts  logger.ts (redaction)
      analytics/  analytics.ts (queue → /analytics/events/batch)
      notifications/ push.ts (token register/refresh/unregister)
      linking/    deep-links.ts (url → route map, shared with web paths)
      network/    netinfo.ts  offline-banner.tsx
      ui/         tokens.ts (from @repo/config/tokens)  Text  Button  Pressable  Card  Skeleton
                  Sheet  Toast  Price  Rating  Badge  Image (expo-image wrapper w/ variant picker)
                  EmptyState  ErrorState  ScreenState
      utils/      money.ts  format.ts  age.ts  (thin; reuse @repo/utils where pure)
    features/
      home/  catalog/  search/  product/  cart/  checkout/  payments/  orders/
      account/  addresses/  wishlist/  coupons/  reviews/  returns/  notifications/
        └ each: api.ts (typed calls) hooks.ts (queries/mutations) components/ screens/ schema.ts
  __tests__/  (jest-expo unit + RNTL)   e2e/ (Maestro flows)
  README.md
```

Shared packages reused without change: `@repo/types` (contracts + envelope), `@repo/config/tokens` (design tokens), `@repo/utils` (pure helpers only; audit each import for Node-only APIs before use). No new shared package is created until two consumers need it (rule from your brief).

## D. Web ↔ mobile feature parity matrix

Legend: ✅ reuse backend as-is · ➕ small backend addition · 📱 mobile-only work · ⛔ intentionally not in v1

| Area | Web feature | Backend source of truth | Mobile plan |
|---|---|---|---|
| Home | Hero/banners (CMS slots, impressions/clicks) | `/homepage/banners`, `/banners/items/:id/*` | ✅ |
| Home | Shop-by-category, rails (featured/best/new/trending), brands, collections, reviews, announcements | `/homepage` (one aggregated call) | ✅ single call, cached 60s |
| Home | CMS block homepage, merchandising sections, age groups | `/cms/homepage`, `/content/sections`, `/content/age-groups` | ✅ render supported block types; unknown blocks skipped safely |
| Home | Personalized rails | `/recommendations/:block`, cx homepage engine | ✅ lazy, below the fold |
| Catalog | Categories/subcategories, brands, collections | `/categories*`, `/brands*`, `/collections*` | ✅ |
| Catalog | Listing + filters + sort + pagination | `/products`, `/categories/:slug?page` | ✅ infinite query, FlashList |
| Catalog | Age/interest discovery landings | `/discovery/*` | ✅ |
| Search | Full search, suggestions, trending, typo tolerance, filters | `/search*` (Meilisearch) | ✅ debounce + abort |
| Product | Gallery, variants, price/MRP/discount, stock, specs, age, trust badges, related | `/products/:slug` | ✅ + ➕ image variants (§F-2) |
| Product | Reviews list, write review with images | `/reviews*`, `/customer-media/review-presign` | ✅ (image upload via presign; Phase 15) |
| Product | Q&A, compare, quick view | `/product-qa*` | ⛔ compare in v1; Q&A read-only if cheap |
| Cart | Add/update/remove, save-for-later, coupon, gift wrap, totals, pincode shipping | `/cart*` | ✅ |
| Cart | Guest cart + merge on login | `X-Guest-Id`, `/cart/merge` | ✅ |
| Auth | Email OTP (primary), password login, register, forgot/reset, magic link | `/auth/*` | ✅ OTP first; magic link ⛔ v1 (opens in browser) |
| Auth | OAuth Google/Apple/Facebook | `/auth/oauth/*` | ➕ native id-token exchange (§F-5); Apple required if Google offered |
| Auth | Sessions list/revoke, change password | `/auth/sessions*` | ✅ |
| Account | Profile, preferences, addresses CRUD, deactivate/delete | `/users/me*` | ✅ |
| Account | Loyalty, returns, support tickets, reviews list | `/loyalty*`, `/returns*`, `/support*` | ✅ Phase 14/15 (returns) ; support ⛔ v1 → web link |
| Checkout | Address select/add, pincode lookup, delivery estimate, coupon, summary | `/checkout/validate`, `/checkout/pincode/:pin`, `/shipping/estimate` | ✅ |
| Checkout | Place order (idempotent), COD (flag), guest checkout | `/checkout/orders`, `/confirm-cod` | ✅ guest checkout ✅ (email required) |
| Payments | Cashfree session, verify-poll, webhook truth, retry, already-paid | `/payments/session/:id`, `/payments/verify/:id`, webhook | ✅ + 📱 native SDK |
| Orders | History (paged), detail, cancel, reorder, invoice PDF, track | `/orders*` | ✅; invoice via share sheet; tracking ➕ if AWB not exposed (§F-7) |
| Coupons | Validate, apply, errors, limits | `/coupons/validate`, `/cart/coupon` | ✅ |
| Wishlist | Guest+user wishlist, move to cart, share link | `/wishlist*` | ✅ |
| Notifications | In-app inbox, unread count, SSE stream | `/notifications*` | ✅ inbox + polling on foreground (SSE ⛔ on mobile; use push) |
| Notifications | Push (order/payment/shipping, promos w/ preference) | none today | ➕ §F-3/F-4 + 📱 |
| Content | Blog, FAQ, policies, contact | `/blogs`, `/faqs`, `/cms/policies` | ✅ policies/FAQ in-app; blog ⛔ v1 (web link) |
| SEO / sitemap / feeds | — | — | n/a (web only) |
| Analytics | GTM | `/analytics/events*` | 📱 first-party events (§28 list) |
| Deep links | — | — | ➕ association files on web (§F-6) + 📱 |

## E. API reuse matrix

| Feature | Existing API | Mobile compatible | Required change | Security risk / note |
|---|---|---|---|---|
| Register / login / OTP / refresh / logout | `POST /auth/*` | ✅ tokens in body | Skip cookies when `X-Client-Platform` present (§F-1) | Cookie-jar + CSRF 403 without change |
| Session restore | `POST /auth/refresh` body token | ✅ | none | 60s replay grace covers cold-start races |
| OAuth | `GET /auth/oauth/:p/start`, `POST …/callback` | ⚠️ web redirect flow | Add native id-token exchange (§F-5) | Verify `aud` server-side |
| Homepage | `GET /homepage`, `/homepage/banners`, `/cms/homepage`, `/content/sections`, `/content/age-groups` | ✅ | none (optionally fold into one) | ~600KB+ if rails are large; app fetches 2–3 calls, not 5 |
| Categories / brands / collections | `GET …` | ✅ | none | public, cached |
| Product list | `GET /products` (page/limit ≤100) | ✅ | expose `thumbnailVariants` (§F-2) | — |
| Product detail | `GET /products/:slug` | ✅ | expose image variants (§F-2) | — |
| Discovery | `GET /discovery/*` | ✅ | none | — |
| Search | `GET /search*` | ✅ | optional `source` from platform header | 30s cache OK |
| Cart | `/cart*` with `X-Guest-Id` | ✅ | none | guest id must be a high-entropy UUID |
| Cart merge | `POST /cart/merge {guestId}` | ✅ | none | call once after login |
| Coupon | `POST /cart/coupon`, `/coupons/validate` | ✅ | none | server decides |
| Addresses | `/users/me/addresses*` | ✅ | none | — |
| Pincode | `GET /checkout/pincode/:pin` | ✅ | none | — |
| Checkout validate / create | `POST /checkout/validate`, `/checkout/orders` | ✅ | none | `forbidNonWhitelisted`: send only DTO fields; `channel` is hard-coded `'web'` → set from platform header (§F-8) |
| Payment session | `POST /payments/session/:orderId` | ✅ | none (optionally omit `return_url` for mobile) | amount server-owned |
| Payment verify | `GET /payments/verify/:orderId` | ✅ | none | poll ≤10× |
| Webhook | `POST /webhooks/cashfree` | n/a | none | already idempotent |
| COD | `POST /checkout/orders/:id/confirm-cod` | ✅ | none | flag-gated |
| Orders list/detail/cancel/reorder | `/orders*` | ✅ | tracking fields if missing (§F-7) | — |
| Invoice | `GET /orders/:id/invoice` (PDF) | ✅ | none | download to cache dir + share |
| Wishlist | `/wishlist*` | ✅ | none | — |
| Reviews | `/reviews*`, review presign | ✅ | none | image type allowlist already enforced |
| Notifications inbox | `/notifications*` | ✅ (no SSE) | none | — |
| Push | — | ❌ | `device_tokens` + register/unregister + sender (§F-3/4) | token ↔ user binding, logout cleanup |
| Analytics | `POST /analytics/events/batch` | ✅ | none | public + idempotent; never send PII |
| Preferences | `/users/me/preferences` | ✅ | none | `notification_push` already exists |
| Rate limiting | global 300/min per IP | ⚠️ CGNAT | key authenticated traffic by user id (§F-9) | false 429s on carriers |

## F. Required backend changes (all additive, web stays untouched)

1. **Mobile-aware cookies + CSRF (P0, Phase 5).** In `AuthController` skip `setCustomerRefreshCookie` when `X-Client-Platform` ∈ {`ios`,`android`}; in `CsrfGuard` allow requests carrying that header (a custom header forces a CORS preflight, which the origin allowlist already rejects for browsers — so it is a valid CSRF signal). Also make the app send `credentials: 'omit'` as belt-and-braces. Tests: guard spec + auth e2e.
2. **Image size variants in storefront views (P0, Phase 3/9).** Extend `SearchView.thumbnailUrl` with `thumbnail: { small, medium }` (or `images[].variants`) resolved from `media_variants`, falling back to `url`. Backward compatible (new optional fields). Alternative if the DAM lacks variants for legacy assets: enable Cloudflare Image Resizing on the R2 custom domain and let the app request `/cdn-cgi/image/width=320/…` — decide in Phase 3 after checking variant coverage in production.
3. **Device token registry (P0, Phase 16).** Migration `0075_device_tokens`: `device_tokens(id, user_id nullable, guest_id, platform, expo_push_token unique, app_version, locale, last_seen_at, revoked_at)`. Endpoints `POST /notifications/devices`, `DELETE /notifications/devices/:token`; revoke on `/auth/logout(-all)` and password reset.
4. **Push sender (P0, Phase 16).** BullMQ worker that drains `push_notifications` via `expo-server-sdk` (FCM/APNs handled by Expo), handles `DeviceNotRegistered` receipts, respects `notification_push` and quiet hours for promos. Wire order/payment/shipment events (already emit in-app + email) to enqueue push.
5. **Native OAuth exchange (P1, Phase 5).** `POST /auth/oauth/:provider/native { idToken }` verifying Google/Apple ID tokens (audience = mobile client ids) and reusing `issueSessionForUser`. New env: `OAUTH_GOOGLE_IOS_CLIENT_ID`, `OAUTH_GOOGLE_ANDROID_CLIENT_ID`, `OAUTH_APPLE_BUNDLE_ID`.
6. **Deep-link association files (P0, Phase 17).** Serve `/.well-known/assetlinks.json` and `/.well-known/apple-app-site-association` from `apps/web/public` (static, correct content types). Website keeps working when the app is absent.
7. **Customer-visible tracking (P1, Phase 14).** Confirm `getOrderDetail` returns shipment `awb`, courier, tracking URL, timeline; if not, add a read-only `shipments` projection to the customer order detail.
8. **Channel/source attribution (P2).** Read `X-Client-Platform` into `orders.channel` (`ios`/`android`), search `source`, and analytics events.
9. **Throttle keying (P1, Phase 20).** For authenticated requests key the global throttler by `user.sub` instead of IP; raise/explicitly configure `THROTTLE_LIMIT` per route class. Prevents carrier-NAT 429 storms.
10. **Docs/Swagger:** tag mobile-used endpoints; publish OpenAPI JSON in CI so the mobile client types can be regenerated/validated against it.

None of these require a second database, a breaking change, or touching web pages.

## G. Required mobile-only functionality

Secure token store (Keychain/Keystore), cold-start session restore, biometric-free (v1), offline banner + cached last-good catalog, image variant picker, pull-to-refresh, bottom sheets for filters/variants, native share (product URL, invoice), push permission flow + settings deep link, notification tap → screen, universal/app links, app-version gate (minimum supported version from `/settings/public` or feature flag → forced update screen), OTA updates via EAS Update for JS-only fixes, crash reporting, store metadata, Play Integrity/App Attest (defer unless fraud appears).

## H. Environment-variable classification (names only)

**Server-only secrets — must never appear in the app or `EXPO_PUBLIC_*`:**
`DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ADMIN_SECRET`, `ADMIN_ENCRYPTION_KEY`, `FIELD_ENCRYPTION_KEY`, `API_SIGNING_SECRET`, `ADMIN_BOOTSTRAP_TOKEN`, `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_WEBHOOK_SECRET`, `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_WEBHOOK_SECRET`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `MEILISEARCH_API_KEY`/`MEILI_MASTER_KEY`, `RESEND_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`/`GOOGLE_API_KEY`, `OAUTH_*_CLIENT_SECRET`, `CAPTCHA_SECRET_KEY`, `VIRUS_SCAN_CLOUD_API_KEY`, `SENTRY_DSN` (server project), `OPS_ALERT_WEBHOOK_URL`, `SECURITY_*_WEBHOOK_URL`, `OTEL_EXPORTER_OTLP_ENDPOINT`, all Vercel/Railway CI tokens.

**Server config (non-secret but server-side):** `NODE_ENV`, `API_PORT`, `API_URL`, `CORS_ORIGINS`, `CORS_VERCEL_SCOPE`, `COOKIE_DOMAIN`, `WEB_APP_URL`, `ADMIN_APP_URL`, `CASHFREE_ENV`, `MEILISEARCH_HOST`, `SEARCH_ENABLED`, `QUEUE_*`, `THROTTLE_*`, `HTTP_REQUEST_TIMEOUT_MS`, `DATABASE_POOL_MAX`, `R2_PUBLIC_URL`, `RESEND_FROM_EMAIL`, `SHIPROCKET_PICKUP_*`, `AI_*`, `OAUTH_REDIRECT_BASE_URL`, `CAPTCHA_PROVIDER`/`CAPTCHA_SITE_KEY`.

**Safe client config already public on web:** `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_STORE_DOMAIN`, `NEXT_PUBLIC_R2_HOSTNAME`, `NEXT_PUBLIC_CASHFREE_ENV` (advisory; the API's `paymentEnv` wins), `NEXT_PUBLIC_GTM_ID`, `NEXT_PUBLIC_SOCIAL_PROFILES`.

**Mobile-specific config (new, all public-safe, set per EAS profile):** `EXPO_PUBLIC_API_URL` (`https://<api>/v1`), `EXPO_PUBLIC_WEB_URL` (`https://www.khilonajunction.com`), `EXPO_PUBLIC_ENV` (development/staging/production), `EXPO_PUBLIC_SENTRY_DSN` (mobile project DSN — public by design), `EXPO_PUBLIC_R2_HOSTNAME`, `EXPO_PUBLIC_GOOGLE_*_CLIENT_ID` (public OAuth client ids), `EXPO_PUBLIC_MIN_SUPPORTED_BUILD`. Build-time secrets (`SENTRY_AUTH_TOKEN` for source maps, Apple/Google signing) live only in EAS Secrets. Note: the API's `CORS_ORIGINS` does not need changing — native requests carry no `Origin`.

## I. Dependency recommendations (with justification)

| Purpose | Package | Why this one |
|---|---|---|
| Framework | `expo` (current stable SDK at init; verify with `npx create-expo-app`), `react-native`, `typescript` | Managed native tooling, EAS Build/Update, New Architecture default |
| Navigation | `expo-router` (+ `react-native-screens`, `react-native-safe-area-context`) | File routes ≈ web URLs → deep links for free, typed routes |
| Server state | `@tanstack/react-query` v5 | Same as web; dedup, stale-while-revalidate, infinite queries, offline retry |
| Client state | `zustand` | Same as web; tiny |
| Validation | `zod` + `@repo/types` | Shared contracts |
| Forms | `react-hook-form` + `@hookform/resolvers` | Same as web |
| Secure storage | `expo-secure-store` | Keychain/Keystore for tokens |
| Fast KV cache | `react-native-mmkv` (optional) | Persist query cache/guest id; dev-client only |
| Lists | `@shopify/flash-list` | Virtualized grids for 5k+ products |
| Images | `expo-image` | Disk/memory cache, blurhash placeholders, priority |
| Gestures/animation | `react-native-reanimated`, `react-native-gesture-handler`, `@gorhom/bottom-sheet` | Native-feel sheets (filters, variants, coupons) |
| Payments | `react-native-cashfree-pg-sdk` (official) | Uses the existing `paymentSessionId`; verify latest version + Expo config plugin at Phase 13 |
| Push | `expo-notifications`, `expo-device`; server `expo-server-sdk` | One token type for both OSes, no Firebase client SDK needed in the app |
| Network state | `@react-native-community/netinfo` | Offline banner, pause polling |
| Linking | `expo-linking` (built into router) | Universal/app links |
| Crash/perf | `@sentry/react-native` (+ `sentry-expo` config plugin) | Source maps via EAS, breadcrumbs, performance |
| Updates | `expo-updates` | OTA JS fixes with EAS Update channels |
| Testing | `jest-expo`, `@testing-library/react-native`, `msw`, Maestro (E2E), `eslint-config-expo` | Standard, CI-friendly |

Deliberately excluded: Redux, NativeWind/Tailwind-RN (tokens are enough; avoids a second styling runtime), Firebase client SDK (Expo push covers it), any WebView-based checkout.

## J. Performance strategy
- **Startup:** minimal root layout, lazy feature imports, SecureStore read + refresh in parallel with home fetch, splash held until first frame of home.
- **Home:** 2 requests above the fold (`/homepage`, `/homepage/banners`); CMS/sections deferred; rails rendered as horizontal FlashLists; images request `small` variants.
- **Lists:** `useInfiniteQuery` + FlashList with stable `id` keys, `estimatedItemSize`, de-dupe by id across pages, abort in-flight page on filter change, prefetch next page at 60% scroll.
- **Images:** variant picker chooses ≤ 2× the rendered width; `expo-image` cache policy `memory-disk`; thumbnails in lists, `large` only in PDP gallery, off-screen gallery pages lazy.
- **Caching:** query `staleTime` mirrors API `max-age` (catalog 60s, homepage 60s, product 300s, cart 0, orders 30s), persisted query cache (MMKV) for instant last-good render offline.
- **Network:** 10s default timeout, 25s for checkout/payments (matches web proxy budget), retry only GET/HEAD and idempotent order creation (same key), exponential backoff, single-flight refresh.
- **Re-renders:** selector-based Zustand, memoized cards, no effects for derived data.
- **Budgets:** JS bundle < 4 MB (Hermes), cold start < 2.5s on mid-range Android, PDP TTI < 1.5s on 4G; measured with Sentry performance + `expo-dev-client` profiler in Phase 20.

## K. Security strategy
- Tokens only in SecureStore; never AsyncStorage/MMKV; cleared on logout, on refresh failure, and on `password-changed`.
- `credentials: 'omit'`, no cookie jar reliance; `X-Client-Platform` header; HTTPS only (`usesCleartextTraffic=false`, ATS default).
- No secrets in the bundle (CI grep for `SECRET|PASSWORD|sk_` in `apps/mobile` and EAS env review).
- Deep links: allowlist of routes; never navigate to arbitrary URLs from a link; verify `orderId` ownership server-side (already enforced).
- Payment: never trust SDK callback; verify-poll + webhook; show "confirming" not "failed" on close; block double submit with UI lock + idempotency key.
- Logging: redact `Authorization`, tokens, emails, phone, addresses in Sentry breadcrumbs (beforeBreadcrumb / beforeSend).
- Screenshots: mark payment/OTP screens `secureTextEntry`/FLAG_SECURE on Android (optional, decide Phase 21).
- Clipboard: OTP autofill via platform APIs only.
- Play Integrity / App Attest: designed as a later hook on `/payments/session` if fraud signals warrant; not v1.
- Backend: §F-1, §F-9; keep `forbidNonWhitelisted`.

## L. Testing strategy
- **Unit (jest-expo):** money/format/age utils, variant picker, query-key builders, API client (timeout, abort, retry rules, refresh single-flight, error normalization), token store, deep-link parser, checkout state machine.
- **Integration (msw + RNTL):** login/OTP → session restore → logout; cart add/update/coupon; checkout validate → order → session → verify states (captured / pending / failed / closed modal / already paid / network drop); order history paging; expired session mid-flow.
- **Contract:** run mobile `zod` decoders against the API's OpenAPI/live responses in CI (`quality-gate` job) so backend drift fails fast.
- **E2E (Maestro on EAS-built dev client, Android emulator in CI, iOS on Mac runner or EAS Workflows):** the 10-step journey from your brief plus slow-network (throttled), airplane mode, duplicate taps, empty cart, out-of-stock, expired coupon, payment cancel (Cashfree sandbox).
- **Backend:** new Vitest specs for every §F change (CSRF bypass rule, device tokens, push worker, native OAuth, throttle keying).
- **Manual matrix:** Android 10–15 small/large screens, iOS 16–18 SE/Pro Max, RTL sanity, dynamic type.

## M. CI/CD strategy
- Extend `ci.yml` (Turbo already picks up `apps/mobile`): `lint`, `typecheck`, `test` (jest), plus `expo-doctor` and a bundle-size check (`npx expo export`) — no native toolchain needed.
- New `mobile-build.yml`: on PR → EAS `preview` build (internal distribution, QR install); on `main` → EAS `production` build **without submit**; `workflow_dispatch` gated `mobile-submit.yml` for store upload (manual approval environment).
- EAS Update channels: `development`, `staging`, `production`; runtime version policy `appVersion`; OTA only for JS changes, never for native/SDK bumps.
- Environments: dev (local API or staging API), staging (Railway staging API + Cashfree sandbox), production (prod API + Cashfree production). Never point a dev build at production Cashfree.
- Secrets in EAS Secrets and GitHub Environments; nothing in `app.config.ts` literals.

## N. Android release strategy
- `applicationId` e.g. `com.khilonajunction.app` (confirm), adaptive icon + splash from brand assets, edge-to-edge status/nav bars, predictive back, permissions: `POST_NOTIFICATIONS` (13+), camera/photos only for review uploads (request lazily), `INTERNET`.
- Signing: EAS-managed upload key; Play App Signing enrolled. AAB via EAS `production`.
- Play Console: data-safety form (email, name, address, purchase history, device token; no ad IDs), content rating, target audience declaration (toys ⇒ do **not** mark "designed for children"; it is a shopping app for adults), privacy policy URL (existing `/policies/privacy-policy`), screenshots 6.5"/10", feature graphic.
- Testing tracks: internal → closed → production staged rollout 10% → 100%.
- Network: OkHttp cleartext off, certificate pinning optional (not v1; rotation risk).

## O. iOS release strategy
- `bundleIdentifier` e.g. `com.khilonajunction.app`, Apple Developer Program enrolment, Associated Domains (`applinks:www.khilonajunction.com`), Push capability, Sign in with Apple (required if Google login ships).
- App icon set, launch screen, safe areas, large-title navigation where native, haptics.
- Signing: EAS-managed certificates/profiles; TestFlight internal → external; App Store Review notes with a sandbox login + Cashfree sandbox card.
- Privacy: App Privacy "nutrition labels" (contact info, purchases, identifiers, diagnostics), Privacy Manifest for required-reason APIs (Expo modules ship theirs), ATT not needed (no tracking SDK).
- Review risks: account deletion path must be in-app (API already has `/users/me/delete-request` → wire it), no mention of Android, working guest browsing before login.

## P. Implementation roadmap (your 22 phases, sequenced)

| Phase | Deliverable | Gate to pass |
|---|---|---|
| 0 Audit | this document | your approval |
| 1 Architecture | ADR-013 mobile architecture; API-change tickets §F | approval of §F list |
| 2 Init | `apps/mobile` scaffold, EAS profiles, Turbo wiring, CI lint/type/test green | `pnpm typecheck && pnpm lint && pnpm test` unchanged for web/api |
| 3 Foundations | tokens → native theme, core UI kit, ScreenState, image variant picker; §F-2 backend | Storybook-less visual QA on dev client |
| 4 API client | typed client, refresh, errors, query keys, msw tests | unit tests |
| 5 Auth | OTP + password + register + forgot; SecureStore; session restore; §F-1 (+§F-5) | integration tests + backend specs |
| 6 Home | 2-call home, banners, rails, CMS sections | perf budget |
| 7 Catalog | tabs, categories, listing, filters sheet, infinite scroll | duplicate-free paging test |
| 8 Search | overlay, suggestions, results, filters | abort/debounce tests |
| 9 PDP | gallery, variants, buy box, related, reviews read | image-size assertion |
| 10 Cart | full cart, coupon, save-for-later, guest→user merge | revalidate-before-checkout test |
| 11 Address | CRUD, pincode lookup, default | form validation tests |
| 12 Checkout | summary, validate, idempotent order, COD | double-tap test |
| 13 Cashfree | native SDK, verify-poll state machine, retry, already-paid | sandbox matrix (success/decline/cancel/timeout/offline) |
| 14 Orders | history, detail, cancel, reorder, invoice share, tracking (§F-7) | — |
| 15 Wishlist/coupons/reviews | wishlist, promo list, write review w/ images | — |
| 16 Push | §F-3/F-4 backend, permission flow, token lifecycle, deep-link taps | end-to-end push on both OSes |
| 17 Deep links | §F-6 files, route map, cold/warm start handling | link verification tools pass |
| 18 Analytics/observability | Sentry, first-party events, redaction | no PII in events (test) |
| 19 Testing | Maestro journey + failure matrix in CI | green on emulator |
| 20 Performance | profiling, list/image tuning, §F-9 | budgets met |
| 21 Security audit | checklist in §K, dependency audit, bundle secret scan | signed-off report |
| 22 Release prep | store listings, screenshots, privacy forms, TestFlight/internal track | **your explicit approval before any submission** |

## Q. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Cashfree RN SDK / Expo compatibility drift | blocks Phase 13 | verify SDK version + config plugin at Phase 2; fallback: Expo dev-client with manual native config, never WebView |
| Cookie jar + CSRF 403 on mobile | every POST fails | §F-1 before Phase 5 |
| Full-size images in grids | slow, expensive 4G usage | §F-2 before Phase 7 |
| Carrier CGNAT throttling | 429 storms at launch/promos | §F-9 + monitor 429 rate |
| Reservation TTL (30 min) vs slow UPI | already documented in prior audit | mobile shows "confirming"; backend flag for manual review exists |
| Apple review rejections (login, deletion, guest access) | launch delay | build to §O from day one |
| Monorepo/Metro resolution with `shamefully-hoist` + React 19.2 (web) vs Expo's React | duplicate React errors | pin mobile React to Expo's version; `pnpm.overrides` scoped; Metro `watchFolders` for `packages/*` |
| CI time growth (EAS builds) | slow PRs | EAS builds only on label/main; JS-only checks on PRs |
| Push token leakage across accounts on shared devices | wrong user notified | revoke on logout; bind token to user on login |
| No staging API today (deploy-api has `staging` env but unverified) | testing against prod | confirm/create Railway staging + Cashfree sandbox before Phase 12 |

## R. Estimated complexity by phase

S ≈ 0.5–1 day, M ≈ 2–3 days, L ≈ 4–6 days, XL ≈ 7–10 days (single senior engineer, excluding store review wait times).

| Phase | Size | Notes |
|---|---|---|
| 1 Architecture | S | mostly written here |
| 2 Init | M | EAS, Turbo, CI, dev client first build |
| 3 Foundations | L | UI kit + §F-2 backend + tests |
| 4 API client | M | high test density |
| 5 Auth | L | 3 login modes + backend §F-1/§F-5 |
| 6 Home | M | CMS block subset |
| 7 Catalog | L | filters sheet, paging edge cases |
| 8 Search | M | |
| 9 PDP | L | gallery, variants |
| 10 Cart | M | |
| 11 Address | S–M | |
| 12 Checkout | L | state machine, COD, guest |
| 13 Cashfree | XL | native SDK, failure matrix, both OSes |
| 14 Orders | M | + tracking §F-7 |
| 15 Wishlist/coupons/reviews | M | upload via presign |
| 16 Push | L | backend worker + client lifecycle |
| 17 Deep links | M | |
| 18 Analytics/observability | M | |
| 19 Testing | L | Maestro + CI emulator |
| 20 Performance | M | |
| 21 Security audit | M | |
| 22 Release prep | L | assets, forms, TestFlight/internal |
| **Total** | **≈ 60–75 engineer-days** | before store review cycles |

---

## MOBILE PROJECT READINESS SCORE: 6 / 10

What is already right (why it is not lower):
- Token-based auth with refresh in the body, guest identity by header, server-authoritative cart/totals, idempotent order creation, atomic payment capture, webhook idempotency, Cashfree session contract with `paymentEnv`, uniform response envelope, typed shared contracts, Zod-validated env, strong rate limiting and RBAC, monorepo tooling that can host the app, a real design-token package, CI with DB-backed integration tests.

What prevents 10/10 (each item is concrete and scheduled above):
1. Login routes always set cookies and the CSRF guard would then reject mobile POSTs (§F-1).
2. No image size variants in storefront responses; the site depends on Next's optimizer (§F-2).
3. Push notifications are an outbox table with no device registry and no sender (§F-3/F-4).
4. No universal/app-link association files on the web domain (§F-6).
5. OAuth is redirect-only; native Google/Apple sign-in needs an id-token exchange (§F-5).
6. Customer shipment tracking exposure unverified; Shiprocket tracking is admin-only (§F-7).
7. Global throttling keyed by IP is fragile for Indian mobile carriers (§F-9).
8. No client-side crash reporting exists anywhere yet (web has none; API Sentry is optional).
9. No mobile CI, no EAS setup, no store accounts confirmed, no staging API confirmed.
10. Web E2E coverage is smoke-level; the critical purchase path has no automated payment-sandbox test to mirror on mobile.

Nothing in this list requires a rewrite. Items 1–7 are small, additive backend changes; the rest is the mobile project itself.

---

## Decisions I need from you before Phase 1/2

1. Approve the §F backend change list (all additive) — or strike items.
2. Confirm bundle/application id (`com.khilonajunction.app`?) and the production web domain `www.khilonajunction.com` for links.
3. Confirm whether a Railway **staging** API + Cashfree sandbox exists; if not, approve creating one before Phase 12.
4. Login priority for v1: email OTP first (matches web), plus Google + Apple? (Apple becomes mandatory on iOS if Google ships.)
5. Store accounts: Apple Developer Program and Google Play Console — existing or to be created (by you; I cannot create accounts).
