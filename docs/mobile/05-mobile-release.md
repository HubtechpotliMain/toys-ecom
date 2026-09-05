# Mobile — Build & Release

Nothing in this repository publishes automatically. Store submission is a manual, reviewer-gated workflow (`mobile-submit.yml`) and still lands only in TestFlight / the Play **internal** track as a draft.

## One-time setup (external accounts — not done yet)

| Step | Who | Command / place |
|---|---|---|
| Expo account + EAS project | you | `cd apps/mobile && npx eas init` → sets `EAS_PROJECT_ID`; add it as an EAS/GitHub variable and to `eas.json` `env` if desired |
| `EXPO_TOKEN` repository secret | you | Expo dashboard → Access tokens → GitHub → Settings → Secrets |
| Apple Developer Program | you | enrol; note the **Team ID** |
| Google Play Console | you | create the app `com.khilonajunction.app`; enable Play App Signing |
| Push credentials | EAS | `eas credentials` → Android FCM V1 service account JSON, iOS APNs key (EAS manages both) |
| Sentry project (mobile) | you | create; set `EXPO_PUBLIC_SENTRY_DSN` per profile and `SENTRY_AUTH_TOKEN` as an EAS secret for source maps |
| Google Sign-In client ids | you | Google Cloud console: iOS client (bundle id), Android client (package + SHA-1 from EAS credentials), keep the existing web client id; set `EXPO_PUBLIC_GOOGLE_*` and `GOOGLE_IOS_URL_SCHEME`; set `OAUTH_GOOGLE_IOS_CLIENT_ID` / `OAUTH_GOOGLE_ANDROID_CLIENT_ID` on the API |
| Sign in with Apple | you | enable the capability for the bundle id; set `OAUTH_APPLE_BUNDLE_ID=com.khilonajunction.app` on the API |
| Universal links / App links | you | fill placeholders in `apps/web/public/.well-known/apple-app-site-association` (`REPLACE_WITH_APPLE_TEAM_ID`) and `assetlinks.json` (`REPLACE_WITH_PLAY_APP_SIGNING_SHA256_FINGERPRINT` — from Play Console → App integrity), deploy the web app |

## Build profiles (`apps/mobile/eas.json`)

| Profile | Purpose | Output | API |
|---|---|---|---|
| `development` | dev client for local Metro | APK / simulator build | staging (override with `EXPO_PUBLIC_API_URL`) |
| `preview` | internal testers | APK (internal distribution) | staging |
| `production` | store builds | AAB / IPA | production |

```bash
cd apps/mobile
eas build --profile development --platform android   # first dev client
eas build --profile preview --platform android       # QA build
eas build --profile production --platform all        # store candidates (no submit)
```

### First installable Android APK — exact steps

No Android SDK or Java is installed on the development machine, so the APK is produced in the cloud by EAS. From the repository root:

```bash
cd apps/mobile
npx eas-cli login                       # Expo account (one-time)
npx eas-cli init                        # creates the EAS project, prints EAS_PROJECT_ID
export EAS_PROJECT_ID=<printed id>      # PowerShell: $env:EAS_PROJECT_ID="<id>"
npx eas-cli build --profile preview --platform android
```

The command prints a build URL and, when finished, a download link for a signed **internal-distribution APK** (EAS generates and stores the keystore the first time). Install it with `adb install <file>.apk` or by opening the link on the phone. Before running it, set the staging API URL in `eas.json` (see `03-mobile-environment.md`); the `preview` profile never targets production.

CI does the same thing automatically once the `EXPO_TOKEN` repository secret exists: label a PR with `mobile-build`, or run **Mobile Build (EAS)** from the Actions tab.

### iOS

iOS builds require an Apple Developer Program membership and run on EAS macOS workers: `npx eas-cli build --profile preview --platform ios` (device build; EAS prompts for the Apple login and creates certificates). No iOS native project was generated or validated in this environment because Expo skips the iOS platform on Windows; the resolved iOS configuration (bundle id, entitlements for push, Sign in with Apple and associated domains, usage strings, URL schemes, deployment target 16.4) was validated with `expo config --type introspect`.

Version: `version` in `app.config.ts` (`1.0.0`) is the marketing version; `APP_BUILD_NUMBER` (EAS env) is the integer build/versionCode. Bump `APP_BUILD_NUMBER` for every store build; bump `version` for user-visible releases (it is also the EAS Update runtime version).

## Over-the-air updates (JS only)

```bash
eas update --channel staging --message "…"      # after merging to main
eas update --channel production --message "…"   # hotfix for a released build
```

Never ship native changes (new SDK, new native module, config plugin changes) via OTA — those need a new store build.

## Android release checklist

- [ ] `APP_BUILD_NUMBER` bumped; `eas build --profile production --platform android` green
- [ ] Play Console: app created, **Play App Signing** on, SHA-256 copied into `assetlinks.json`
- [ ] Data safety form: collects name, email, phone, address (checkout), purchase history, device push token, crash diagnostics; no ads, no location
- [ ] Target audience: adults (shopping app for parents) — do **not** opt into "designed for families"
- [ ] Content rating questionnaire, privacy policy URL `https://www.khilonajunction.com/policies/privacy-policy`
- [ ] Store listing: title, short/long description (drafts in `docs/mobile/store/`), 6.5" phone screenshots (min 4), feature graphic 1024×500, adaptive icon
- [ ] Internal testing track → closed testing → production with staged rollout (10 % → 50 % → 100 %)

## iOS release checklist

- [ ] Apple Developer Program active; bundle id `com.khilonajunction.app` with Push Notifications, Sign in with Apple, Associated Domains capabilities
- [ ] `eas build --profile production --platform ios` green (EAS manages certificates/profiles)
- [ ] App Privacy answers: Contact Info, Purchases, Identifiers (device id), Diagnostics; none used for tracking → no ATT prompt
- [ ] Export compliance: `ITSAppUsesNonExemptEncryption=false` (already set)
- [ ] Review notes: demo account (OTP login needs a mailbox the reviewer can read — provide a password account instead), Cashfree **sandbox** must be enabled on the API used for review, note that account deletion is under Account → Profile
- [ ] Screenshots 6.7" and 6.5" (min 3 each), app preview optional
- [ ] TestFlight internal → external → App Store review

## Rollback

- JS regression: `eas update --channel production --republish --group <previous-group-id>`.
- Native regression: halt the staged rollout in Play Console / remove from sale on App Store Connect; ship a fixed build.
- Server side: raise `MOBILE_MIN_SUPPORTED_BUILD` on the API to force affected builds to update (last resort — it blocks those users until they update).
