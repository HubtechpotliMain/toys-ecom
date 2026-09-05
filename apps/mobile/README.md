# Khilona Junction — Mobile App

Native Android + iOS storefront for [khilonajunction.com](https://www.khilonajunction.com), built with Expo SDK 57 / React Native and Expo Router. It talks directly to the existing NestJS API (`apps/api`) with bearer-token sessions; nothing in this app is a WebView and there is no second backend.

## Quick start

```bash
pnpm install                                   # repo root
cp apps/mobile/env.example apps/mobile/.env    # then set EXPO_PUBLIC_API_URL
pnpm --filter @toy-ecom/mobile dev             # Metro for a development build
```

The app needs a **development build** (native Cashfree SDK + push); Expo Go is not supported. Build one with `eas build --profile development --platform android|ios` or `pnpm --filter @toy-ecom/mobile android` if the Android SDK is installed.

## Scripts

| Script | Purpose |
|---|---|
| `dev` | Metro bundler (`expo start --dev-client`) |
| `lint` / `typecheck` / `test` | quality gates, also run by `.github/workflows/mobile-ci.yml` |
| `build` | Metro export of both platform bundles with a size budget (CI only) |
| `doctor` | `expo-doctor` |
| `android` / `ios` | local native build + install |

## Documentation

All mobile documentation lives in [`docs/mobile`](../../docs/mobile):

- `00-mobile-architecture-audit.md` — repository audit that preceded the app
- `01-mobile-architecture.md` — architecture and the transport-aware auth design
- `02-mobile-development.md` — day-to-day development guide
- `03-mobile-environment.md` — environments, config classes, headers
- `04-mobile-testing.md` — automated tests and the manual device matrix
- `05-mobile-release.md` — EAS profiles, store checklists, rollback
- `06-mobile-troubleshooting.md` — symptom → cause → fix table
- `07-mobile-production-readiness.md` — final audit, readiness scores, blockers

## Non-negotiables

- No server secret is ever referenced here; only `EXPO_PUBLIC_*` config enters the bundle (CI greps for it).
- Payment success is decided by the backend (`/checkout/orders/:id/payment/verify` + Cashfree webhook), never by the SDK callback.
- Tokens live in `expo-secure-store`; cookies are never used.
