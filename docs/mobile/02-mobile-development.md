# Mobile — Development Guide

App location: `apps/mobile` (Expo SDK 57, React Native 0.86, Expo Router, TypeScript). It is a normal workspace package of the existing pnpm/Turborepo monorepo and consumes the production NestJS API directly. It never uses the website's `/api/proxy`, cookies or Next.js code.

## Prerequisites

- Node 22, pnpm 9.15 (same as the rest of the repo). `pnpm install` at the repository root installs the app.
- A **development build** of the app on a device or emulator (the native Cashfree SDK and push notifications are not available in Expo Go):
  - Android: Android Studio + an emulator, or a physical device with USB debugging. `pnpm --filter @toy-ecom/mobile android` builds and installs a dev client locally (needs the Android SDK), **or** `eas build --profile development --platform android` produces an installable APK without a local toolchain.
  - iOS: a Mac with Xcode for local builds, or `eas build --profile development --platform ios` (simulator build) / a physical device via EAS.
- The API running locally (`pnpm dev:api`, port 3001) or the staging API.

## Running

```bash
# From the repo root
pnpm --filter @toy-ecom/mobile dev        # starts Metro for the dev client
```

Environment for local development is read from `apps/mobile/.env` (copy `apps/mobile/env.example`). For a physical device on the same Wi-Fi set `EXPO_PUBLIC_API_URL=http://<your-lan-ip>:3001/v1`. Android emulators reach the host at `http://10.0.2.2:3001/v1`.

The API's CORS allowlist does **not** need changes for the app (native requests carry no `Origin` header). In development Android cleartext HTTP is allowed by `app.config.ts` only when `APP_ENV=development`.

## Project layout

```
apps/mobile/
  app/                     expo-router routes (thin; compose feature screens)
    (tabs)/                Home, Categories, Search, Cart, Account
    products/[slug]/       PDP, reviews list, write review
    categories/[slug]/     category + subcategory listings
    brands/, collections/, explore/[type]/[slug]
    checkout/              single-screen checkout + payment result
    account/               orders, addresses, wishlist, notifications, profile, settings, security, returns
    auth/                  login (OTP first), register, forgot password (modals)
    pages/[slug], policies/ CMS content rendered natively
  src/core/                api client, auth/token store, config, storage, observability, analytics,
                           notifications (push), linking (deep links), network, ui (design system), utils
  src/features/<name>/     api.ts (typed calls) · hooks.ts (TanStack Query) · components · screens · store (Zustand)
  assets/images/           icon, adaptive icon, splash, notification icon (generated from brand assets)
  scripts/export-bundle.mjs  CI bundle export + size budget
  jest.config.js, jest.setup.ts  unit/integration test setup (native modules mocked)
```

Design system: `src/core/ui/theme.ts` derives colours, spacing, radii and the type scale from `@repo/config/tokens` — the same tokens the website uses. Components (`Text`, `Button`, `AppImage`, `Field`, `Sheet`, `Toast`, `ScreenState`, …) live in `src/core/ui`. Do not hard-code colours in screens.

## Key rules

- **Server is the source of truth.** Prices, stock, totals, coupon validity and payment status only ever come from API responses. Cart writes are not optimistic.
- **All HTTP goes through `src/core/api/client.ts`.** It adds the bearer token, guest id, platform headers, timeouts, retry rules and error normalisation. Never call `fetch` from a screen.
- **Tokens live only in `expo-secure-store`** (`src/core/auth/token-store.ts`). Never put them in MMKV/AsyncStorage/logs.
- **Images go through `AppImage`**, which picks the DAM rendition (150/320/640/1280, webp/avif) for the rendered box. A card must never load a 1280px image (dev builds warn).
- **Pending orders:** once an order row exists the checkout screen switches to "pay for this order" (inputs locked, saved total shown). Any edit that would change the order abandons it and rotates the idempotency key (`features/checkout/store.ts`); re-entry runs one silent verify, never a polling loop.
- **Recommendation payloads:** PDP `recommendations.*` are the legacy `ProductListItem` shape — always pass them through `features/catalog/adapters.ts` before a `ProductCard`.
- **Payments:** the Cashfree SDK callback is never treated as success. `src/features/payments/machine.ts` + `usePayment.ts` implement the verified flow; see `docs/mobile/01-mobile-architecture.md` §9.
- **Deep links:** only URLs matched by `src/core/linking/routes.ts` open a screen. Add a row there (and to `app.config.ts` intent filters / the AASA file on the web) when a new web route should be linkable.

## Adding a screen

1. Put data access in `src/features/<feature>/api.ts` (typed against `@repo/types` or `src/core/api/types.ts`).
2. Add a hook in `hooks.ts` using `qk` keys from `src/core/api/query-keys.ts` and a `staleTime` from `STALE`.
3. Build the screen under `src/features/<feature>/` using `ScreenState` for loading/error/empty.
4. Add a thin route file in `app/`.
5. Add tests under `src/**/__tests__/`.

## Commands

| Command | What |
|---|---|
| `pnpm --filter @toy-ecom/mobile lint` | ESLint (expo config + repo rules) |
| `pnpm --filter @toy-ecom/mobile typecheck` | `tsc --noEmit` |
| `pnpm --filter @toy-ecom/mobile test` | Jest (jest-expo) |
| `pnpm --filter @toy-ecom/mobile build` | Metro export of the JS bundle with a size budget (CI) |
| `pnpm --filter @toy-ecom/mobile doctor` | `expo-doctor` dependency/config check |
| `cd apps/mobile && eas build --profile preview --platform android` | internal-distribution APK (staging API) |

## Debugging

- Metro logs show `[warn]`/`[error]` lines from `src/core/observability/logger.ts` in development only.
- `[AppImage] oversized rendition` warnings mean a component requested an image larger than 2.2× its box — fix the `width` prop.
- Payment issues: enable the Cashfree **sandbox** on the API (`CASHFREE_ENV=sandbox`) and use Cashfree's test cards/UPI ids; the app's `paymentEnv` follows the API.
