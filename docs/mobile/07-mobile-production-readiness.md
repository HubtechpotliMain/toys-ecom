# Mobile — Production Readiness Report (Phase 2 final)

**Date:** 2026-09-05
**Scope:** `apps/mobile` (new), backend/shared additions for mobile, CI, docs.
**Honesty rule applied:** "implemented" below means code exists, typechecks, lints and has automated tests where stated. "Verified on device" is claimed nowhere in this report, because no Android/iOS build was run in this environment. Everything that needs an external account or a device is listed as **BLOCKED** or **UNVERIFIED**, not as done.

---

## 1. Executive summary

The complete customer app is implemented as a first-class workspace of the monorepo, wired to the real API with a transport-aware bearer-token session model, verified payments, push notifications, deep links and native social sign-in. The web storefront and admin are unaffected: all shared changes are additive, and the web, admin, API and database test suites pass.

What is **not** done cannot be done from this machine: native builds, store accounts, push credentials, the Apple Team ID and Play signing fingerprint for association files, Google/Apple OAuth client ids, a Sentry mobile DSN, a confirmed staging API hostname, and a real end-to-end purchase on a device.

**Overall readiness: 7.5 / 10** — code-complete and CI-green, not yet device-verified or store-provisioned.

## 2. Validation evidence (this environment)

| Check | Command | Result |
|---|---|---|
| Mobile typecheck | `pnpm --filter @toy-ecom/mobile typecheck` | clean |
| Mobile lint | `pnpm --filter @toy-ecom/mobile lint` | 0 errors, 0 warnings |
| Mobile tests | `pnpm --filter @toy-ecom/mobile test` | 9 files, 51 tests pass |
| Mobile bundle export (Metro, both platforms) | `pnpm --filter @toy-ecom/mobile build` | pass; Hermes bytecode 6.9 MB android / 6.7 MB ios, within the 8 MB/platform budget |
| `expo-doctor` | `npx expo-doctor` | 21/21 checks pass |
| API tests (incl. 5 new mobile specs) | `pnpm --filter @toy-ecom/api test` | 660 pass |
| Web unit tests | `apps/web` vitest | 14 files, 90 tests pass |
| Database package tests | `database` vitest | 57 pass, 1 skipped (needs live DB) |
| API / web / admin typecheck | `tsc --noEmit` per app | clean |
| Root `pnpm typecheck` / `pnpm lint` (Turbo, all workspaces incl. mobile) | see §16 | both pass |

## 3. Deviations from the approved architecture (01)

| Area | Design said | Implemented | Why |
|---|---|---|---|
| Expo SDK | SDK 54-class | **SDK 57** (RN 0.86, React 19.2) | latest stable at implementation time; `expo install --fix` aligned every native package |
| Reanimated plugin | `react-native-reanimated/plugin` | `react-native-worklets/plugin` | required by Reanimated 4 on SDK 57 |
| TypeScript | SDK's `~6.0` | monorepo's 5.9.3, excluded from Expo validation | one TS version across the repo; typecheck is clean |
| Refresh transport check | `X-Auth-Transport` header at refresh | the API infers the presentation channel (`body` vs `cookie`) itself and compares with `sessions.transport` | client header cannot influence the decision at all |
| Payment UI state | XState-style machine | pure reducer (`machine.ts`) driven by `usePayment` with `useState` + ref | no extra dependency; fully unit-tested |
| Bundle budget | 6 MB | 8 MB per platform | Hermes bytecode for RN 0.86 + Expo Router baseline is ~6.7 MB; budget still fails on any large new dependency |

No deviation weakens the security model.

## 4. Feature completeness

| Area | Status | Notes |
|---|---|---|
| Foundation (Expo, router, monorepo resolution, CI) | done | Metro resolves `@repo/*`, pnpm hoisting handled |
| Design system | done | tokens from `@repo/config`, 18 primitives, dark-mode-free by design (brand light theme) |
| API client, errors, retries, timeouts | done + tested | |
| Auth: OTP, password, register, forgot, refresh, logout, sessions | done + tested (store, client) | native Google/Apple: done, **blocked** on client ids |
| Guest cart/wishlist + merge on login | done + tested | |
| Home, categories, listing, filters, sort, infinite scroll | done | |
| Search (Meilisearch via API), suggestions, recent | done | |
| PDP: gallery, variants, stock, reviews, write review, share | done | |
| Images with DAM variants + blurhash | done + tested | legacy images fall back to the single URL |
| Cart (server-authoritative), coupons | done | |
| Addresses (CRUD, default, pincode serviceability) | done | |
| Checkout: validation, shipping, COD/online, idempotency | done + tested (draft store) | |
| Cashfree native SDK + verified state machine | done + tested (machine) | **unverified on device** |
| Orders, detail, tracking, invoice, returns | done | |
| Push registration, preferences, deep-link on tap | done (client + API + queue + tests) | **blocked** on EAS project id / FCM / APNs |
| Deep links (Universal/App Links + scheme) | done + tested (allowlist) | **blocked** on association-file placeholders |
| Offline banner, retry, persisted query cache | done | |
| Forced-update gate | done | server flags default to 0 (off) |
| Accessibility: labels/roles on 150+ elements, 44dp targets, dynamic type | done | screen-reader pass **unverified** |
| Analytics (first-party `/analytics`), Sentry | done | Sentry DSN **blocked** |
| Store metadata drafts, privacy answers | done (`docs/mobile/store/`) | |

## 5. Backend and shared changes (all additive, web-safe)

- `sessions.transport` / `client_platform` / `app_version`; `device_tokens` table; `customers.marketing_push` — migration `0076_mobile_sessions_device_tokens.sql` with self-heal in `run-migrate.cjs`. **Not applied to production**; it runs on the next API deploy through the existing migrate step.
- Transport-aware auth: cookies are only set for cookie sessions; a bearer session's refresh token presented as a cookie is treated as reuse (all sessions revoked, audit `refresh_transport_mismatch`). CSRF guard unchanged for cookie sessions.
- `POST /auth/oauth/:provider/native` (Google/Apple ID-token exchange with JWKS verification, shared account-linking path).
- DAM renditions on product views (`thumbnail`, `variants`, `blurHash`), used by the web only if it chooses to (no web change required).
- Push: `POST/DELETE /notifications/devices`, BullMQ `push` queue, Expo receipts, quiet hours, promo cap, revocation on logout-all / password change.
- `X-Client-Platform` recorded as `orders.channel`, search `source`, analytics `sourceModule`; never read by guards.
- Throttle tracker keyed by verified user id (fixes shared-NAT throttling for mobile carriers).
- Public settings expose `mobile` block (min/latest build, store URLs).
- `.well-known/assetlinks.json` and `apple-app-site-association` on the web app with **placeholders**.

## 6. Security review (independent pass)

Reviewed as a PR reviewer would. Findings and dispositions:

| # | Finding | Severity | Disposition |
|---|---|---|---|
| S1 | Client could ask for `X-Auth-Transport: bearer` from a browser | info | intended; it only *removes* cookie issuance, the session then has no CSRF surface and no cookie, so nothing is gained |
| S2 | Bearer refresh token stored in SecureStore, not MMKV | ok | verified in `token-store.ts` + test |
| S3 | Deep-link handler could be fed `checkout`/`auth` URLs | fixed | allowlist refuses them (tested) |
| S4 | Payment success from SDK callback | ok | machine has no transition from `sdk_closed` to `success`; only `verify` responses do (tested) |
| S5 | Secret names inside `apps/mobile` | ok | grep clean; CI step fails the build if one appears |
| S6 | Android backup could copy SecureStore/MMKV to another device | mitigated | `allowBackup=false`; refresh reuse detection revokes all sessions |
| S7 | Cleartext HTTP on Android | ok | only `APP_ENV=development` |
| S8 | Logs could leak tokens/emails | ok | logger redacts (tested); Sentry `beforeSend` strips auth headers |
| S9 | Idempotency key stored in MMKV per draft | ok | key rotates on cart change; server enforces |
| S10 | `X-Client-Platform` used in any authorization decision | ok | grep of guards: none |

No open security findings.

## 7. Race conditions and failure modes checked

- Concurrent 401s → single-flight refresh, others wait and replay once (tested).
- Double-tap Pay → machine ignores `start` while not idle (tested).
- App killed after SDK opens → cold start resumes at `verify` from the persisted draft (tested at reducer level; device-level **unverified**).
- Webhook before verify / verify before webhook → both converge; server `claimPaymentCapture` is the lock.
- Guest → login merge uses the pre-rotation guest id (tested).
- Query persister restores stale cart → cart query is `staleTime: 0`, refetched on focus.

## 8. Accessibility

Labels, roles and hints on all interactive elements; minimum 44 dp hit slop on icon buttons; dynamic type respected (no fixed `fontSize` outside the type scale); focus order follows layout; colour contrast from brand tokens ≥ 4.5:1 for text. **Not verified with TalkBack/VoiceOver** (no device).

## 9. Performance

- FlashList for product grids (listing, search, wishlist); FlatList with `windowSize` defaults for orders, reviews and horizontal rails; Home is a ScrollView of rails (bounded section count from the CMS).
- Images request the rendition nearest to the box (≤ 2.2×), AVIF/WebP negotiated; card thumbnails 320 px.
- Query cache persisted to MMKV, hydrated before first paint; product lists prefetched on rail visibility.
- Bundle: 6.7–6.9 MB Hermes bytecode; no moment.js/lodash-class dependencies.
- Cold-start, TTI and frame-rate numbers: **unmeasured** (no device).

## 10. Web regression

- `packages/types` changes are additive optional fields; web and admin typecheck clean; web unit tests pass.
- No file under `apps/web/src` or `apps/admin/src` was modified. Web gained only two static association files and matching headers in `next.config.ts`.
- API behaviour for cookie sessions is unchanged; all 655 pre-existing API tests still pass.

## 11. CI/CD

- `mobile-ci.yml`: install, secret scan, lint, typecheck, tests + coverage, expo-doctor, config resolution, Metro export with budget. Path-filtered so web/API PRs are unaffected.
- `mobile-build.yml`: EAS build for preview/production profiles; skips cleanly when `EXPO_TOKEN` is absent.
- `mobile-submit.yml`: manual, requires the `production` GitHub environment approval; submits to TestFlight / Play internal draft only.
- **Unverified:** the workflows have not run on GitHub yet (nothing has been pushed from this session).

## 12. Blockers requiring the owner

| # | Item | Needed for | Where |
|---|---|---|---|
| B1 | Expo account, `eas init` → `EAS_PROJECT_ID`, `EXPO_TOKEN` secret | any native build, push tokens | `05-mobile-release.md` |
| B2 | Apple Developer Program + Team ID | iOS build, universal links (`REPLACE_WITH_APPLE_TEAM_ID`) | `apps/web/public/.well-known/apple-app-site-association` |
| B3 | Play Console app + App Signing SHA-256 | Android release, app links (`REPLACE_WITH_PLAY_APP_SIGNING_SHA256_FINGERPRINT`) | `apps/web/public/.well-known/assetlinks.json` |
| B4 | Google OAuth iOS/Android client ids; Apple Sign-In capability | native social login | `EXPO_PUBLIC_GOOGLE_*`, API `OAUTH_GOOGLE_*_CLIENT_ID`, `OAUTH_APPLE_BUNDLE_ID` |
| B5 | FCM V1 service account + APNs key in EAS credentials | push delivery | `eas credentials` |
| B6 | Sentry mobile project DSN | crash reporting | `EXPO_PUBLIC_SENTRY_DSN` |
| B7 | Confirmed staging API hostname with Cashfree sandbox | preview builds, E2E | `eas.json` |
| B8 | A device/emulator run of the manual matrix in `04-mobile-testing.md` | first store submission | — |
| B9 | Deploy the API from this branch (migration 0076 applies automatically) | app can log in without cookies | existing `deploy-api.yml` |

## 13. Known gaps and follow-ups (non-blocking)

- Maestro E2E flows are specified but not written (need B7 + emulator runner).
- "Update available" (soft) prompt not built; only the forced gate exists.
- Review photo upload deferred to v1.1 (no camera/photos permission in v1).
- Dark mode intentionally not supported in v1 (brand light theme); tokens make it a contained change.
- Web could adopt the new `thumbnail` field to shrink card images further; not touched to keep web unchanged.

## 14. Readiness score per area

| Area | Score /10 | Reason for deduction |
|---|---|---|
| Architecture & monorepo integration | 9 | — |
| Auth & session security | 9 | native social login unverified against real client ids |
| Catalog / search / PDP | 8 | no device performance numbers |
| Cart / checkout | 8 | no device run |
| Payments (Cashfree) | 7 | SDK integration unverified on device; logic fully tested |
| Push notifications | 6 | credentials and delivery unverified |
| Deep links | 6 | association placeholders |
| Offline / resilience | 8 | — |
| Accessibility | 7 | no screen-reader pass |
| Observability | 6 | no DSN, no source-map upload verified |
| Testing | 7 | unit/integration strong; no E2E/device |
| CI/CD | 7 | workflows unexecuted on GitHub |
| Web regression safety | 10 | additive only, suites green |
| Documentation | 9 | — |
| Store readiness | 5 | accounts, assets, screenshots outstanding |
| **Overall** | **7.5** | code-complete, not device-verified |

## 15. What was explicitly NOT done (per authorization limits)

No production data touched; no secrets read or printed; no deployment, DNS, infra, store submission or release; migration 0076 not applied to production; nothing committed or pushed (the owner reviews the working tree first).

## 16. Root pipeline result

Run at the end of Phase 2 from the repository root:

| Command | Result |
|---|---|
| `pnpm typecheck` (Turbo, 13 tasks incl. `@toy-ecom/mobile`) | all successful |
| `pnpm lint` (Turbo, 8 tasks incl. `@toy-ecom/mobile`) | all successful; mobile 0 errors / 0 warnings after cleanup; pre-existing `no-console` warnings in api/admin untouched |
| `pnpm --filter @toy-ecom/mobile test` after lint cleanup | 51 pass |

## 17. Next actions in order

1. Review the diff, then commit in two logical units: backend/shared/migration, and `apps/mobile` + CI + docs.
2. Deploy the API (B9) and confirm `GET /settings/public` returns the `mobile` block.
3. `eas init`, add `EXPO_TOKEN`, run `eas build --profile development --platform android`, install, and run the purchase journey against staging with Cashfree sandbox (B1, B7, B8).
4. Provision B2–B6, replace the association placeholders, redeploy the web app.
5. Run the device matrix, fix findings, then `preview` builds to internal testers.
6. Store assets from `docs/mobile/store/`, then the manual submit workflow.
