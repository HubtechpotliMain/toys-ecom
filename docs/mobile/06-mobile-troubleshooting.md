# Mobile — Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| App shows "Missing app configuration: apiUrl" at launch | `APP_ENV`/`EXPO_PUBLIC_API_URL` not set for this build profile | check `eas.json` `env` for the profile, or `apps/mobile/.env` locally |
| Every POST returns 403 "CSRF validation failed" | the API is not running the transport-aware auth change (migration 0076 / `AuthController`), so it set a cookie the device replayed | deploy the API from this branch; the app never needs cookies |
| Login works but the next app start is signed out | refresh rejected: token reuse detected (another device rotated the same token — e.g. restoring a backup of the app onto a second phone) | expected security behaviour; sign in again. `allowBackup=false` prevents this on Android |
| "Your session expired" right after login on staging | API `JWT_ACCESS_SECRET` differs between the instance that issued and the one verifying (multiple API instances with different env) | align env across instances |
| Push token never registers (`push.no_project_id` in logs) | `eas init` not run → no EAS project id | run `eas init`, rebuild |
| Push registered but nothing arrives | API worker role not running the `push` queue, or `expo-server-sdk` missing on the API image | check `QUEUE_ROLE`/`QUEUE_MODE` (push is in the critical set), `pnpm --filter @toy-ecom/api ls expo-server-sdk` |
| Cashfree sheet opens then immediately errors `payment_session_id_invalid` | API `CASHFREE_ENV` and the Cashfree credentials disagree (sandbox keys in production mode or vice versa) | the app follows `paymentEnv` from the API; fix the API env |
| Payment succeeded in the bank app but the order shows "Confirming your payment" | webhook delayed / not reaching the API | check `/webhooks/cashfree` reachability and `webhook_events`; the order confirms automatically when the webhook or the next verify lands |
| Universal links open Safari/Chrome instead of the app | association files not deployed, placeholders not replaced, or served with a redirect / wrong content type | `curl -I https://www.khilonajunction.com/.well-known/apple-app-site-association` must be 200 + `application/json`; Android: `adb shell pm get-app-links com.khilonajunction.app` |
| Product images look blurry in the grid | the API is serving `thumbnail: null` (legacy `product_images` rows have no DAM renditions) | re-upload those images through the admin DAM so variants are generated |
| `[AppImage] oversized rendition` warning in dev | a component passes a `width` larger than its box | fix the `width` prop of `AppImage` |
| Jest: "Cannot use import statement outside a module" | a new native package needs Babel | add it to `TRANSFORM_ALLOWLIST` in `apps/mobile/jest.config.js` |
| Jest: "The module factory of jest.mock() is not allowed to reference…" | variable in a mock factory not prefixed with `mock` | rename (see `jest.setup.ts`) |
| Metro: duplicate React / hooks error | a package pulled a second React | `pnpm why react` in `apps/mobile`; pin to the Expo SDK's React version (`npx expo install --fix`) |
| `expo export` fails with `spawnSync cmd.exe ENOENT` | shell-less sandbox | `scripts/export-bundle.mjs` already runs the CLI via Node; make sure you run that script, not a shell alias |
| Checkout opens in "Complete payment" mode unexpectedly | the draft still holds an unpaid order from an earlier attempt (6 h TTL) | tap "Change address or items instead" (abandons it) or pay it; Cart → Checkout always starts fresh |
| Forced-update screen appears on a fresh build | `MOBILE_MIN_SUPPORTED_BUILD` on the API is higher than `APP_BUILD_NUMBER` of the build | bump the build number or lower the API setting |
| Android release build crashes at start with Proguard enabled | a native module needs keep rules | add rules via `expo-build-properties` `extraProguardRules`; report in Sentry first |
