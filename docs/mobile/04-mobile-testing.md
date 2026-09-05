# Mobile — Testing

## What exists

| Layer | Location | Runs in | Covers |
|---|---|---|---|
| Unit / integration (Jest, jest-expo, RNTL) — 14 files, 78 tests, 25 % statement coverage floor enforced | `apps/mobile/src/**/__tests__` | CI (`mobile-ci.yml`) and `pnpm --filter @toy-ecom/mobile test` | API client (bearer/guest headers, `credentials: omit`, single-flight refresh, replay-once on 401, session cleared only on a rejected refresh, GET-only retries, idempotent-key POST retry, abort, error normalisation, 429 `Retry-After`); payment state machine (success only via backend verify, closed modal ≠ failed, pending budget → "confirming", duplicate-tap guard, retry without a second order, retry after a declined payment reuses the reopened order, already-paid, single-verify resume after cold start, 404 after close = unpaid, network errors during verify); checkout draft (idempotency key stability, buy-now reset, order abandoned when address/gift change, payment-method switch keeps the order); API error copy (no raw 5xx text, field details folded); query policy (persisted roots exclude user data, retry rules, fail-fast mutations); analytics allow-list (no PII, batching, offline queue); PDP recommendation adapter; HTML/entity decoding and formatting helpers; deep-link allowlist (products/categories/brands/collections/explore/search/orders/pages/policies; refuses checkout/auth/api/foreign hosts/malformed ids; custom scheme); image variant picker (density-aware rendition choice, 3× cap, modern formats only for gallery, fallbacks, blurhash); SecureStore token store (write order, device-only accessibility, corrupt snapshot); guest id lifecycle; auth store (merge cart+wishlist with the **old** guest id then rotate, logout revokes server session and clears storage even when offline, restore without network); checkout draft (idempotency key stability, buy-now reset); log redaction; money formatting |
| Backend (Vitest, `apps/api/test`) | `auth-transport.spec.ts`, `push-notifications.spec.ts`, `native-id-token.spec.ts`, `media-variants.spec.ts`, `throttle-tracker.spec.ts` | existing `ci.yml` | transport-aware issuance and refresh (bearer token via cookie ⇒ revoke-all), device-token revocation on logout-all, push payload/channels/quiet hours/receipt handling, Google/Apple ID-token verification (signature, aud, iss, exp, alg=none, unknown kid, unverified email), DAM renditions + legacy fallback, throttle keyed by verified user id |
| Web regression | `apps/web` Vitest + `tsc`, `apps/admin` `tsc` | existing CI | shared-type changes are additive; both typecheck clean |

Native modules (SecureStore, MMKV, notifications, NetInfo, Sentry, Cashfree SDK, expo-router) are replaced by in-memory doubles in `apps/mobile/jest.setup.ts`, so the suite runs in plain Node in a few seconds.

## Running

```bash
pnpm --filter @toy-ecom/mobile test              # all
pnpm --filter @toy-ecom/mobile test -- --watch   # watch mode
pnpm --filter @toy-ecom/mobile test -- src/features/payments   # one area
```

## Manual / device matrix (required before the first store submission)

These cannot run in CI without device infrastructure and were **not** executed in this environment:

1. **Purchase journey (sandbox):** open → OTP login → category → search → PDP → add to cart → checkout → pay with Cashfree sandbox UPI/card → confirmation → order history → order detail → invoice share.
2. **Payment failure matrix:** sandbox decline; close the Cashfree sheet (expect "Payment not completed", no order failure); airplane mode during verify (expect "Confirming your payment"); tap Pay repeatedly (one order); kill the app after the SDK opens, reopen (resumes at verify); pay an already-paid order from My Orders (expect "Already paid").
3. **Session:** cold start after 15 min (silent refresh), after 200 days (signed out gracefully), password change on web (app signs out on next call), Sign out everywhere.
4. **Guest:** add to cart as guest → login → items merged; logout → cart empty.
5. **Push:** grant permission → place order → receive "Order confirmed" → tap → lands on the order; logout → no further pushes on that device.
6. **Deep links:** `https://www.khilonajunction.com/products/<slug>` from Messages/WhatsApp opens the PDP (after association files are live); checkout URLs open the website.
7. **Accessibility:** TalkBack/VoiceOver through PDP → cart → checkout; dynamic type at 130 %.
8. **Devices:** Android 10–15 (small + large), iOS 16–18 (SE + Pro Max).

## Planned E2E (Maestro)

`apps/mobile/e2e/` is reserved for Maestro flows driving an EAS development build against the staging API. Flows to script first: `login-otp.yaml`, `browse-search-pdp.yaml`, `cart-checkout-sandbox.yaml`, `payment-cancel.yaml`, `orders.yaml`. They require a staging API with Cashfree sandbox and an emulator runner; both are external dependencies listed in `07-mobile-production-readiness.md`.
