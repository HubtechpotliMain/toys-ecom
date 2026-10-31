# Analytics and consent audit (2026-10-30)

## Implementation (verified in code)

- `apps/web/lib/analytics/consent-bootstrap.ts`, inlined in `app/layout.tsx`, runs before any tag. It sets Google Consent Mode v2 defaults: `ad_storage`, `ad_user_data`, `ad_personalization`, `analytics_storage` = denied; functionality and security = granted; `ads_data_redaction` on. It installs an `fbq` stub, so the GTM container's own Custom HTML Meta Pixel tag (known from the Oct audit) cannot fire. It loads GTM **`GTM-TBS6L6VM`** only after analytics or marketing consent, and Meta Pixel **`1369075972066142`** only after marketing consent.
- `apps/web/lib/analytics/events.ts` is the single e-commerce event module. Item id = product slug (same as the feed `g:id`), currency INR, transaction id = order number. Purchase fires only for a server-confirmed sale (captured prepaid or confirmed COD), once (`kj_purchase_tracked_v2`), with the server's totals including delivery and the COD fee. Without consent it sends nothing and keeps the order reportable later.
- Consent UI: `components/security/CookieConsentBanner.tsx` (Essential only / Analytics / Accept all). The choice is stored locally and also POSTed to `/security/compliance/consent`. A choice expires after 12 months. Withdrawing marketing revokes Meta consent and reloads.

## Verified live (before consent, built-in browser, 2026-10-30)

Fresh profile on `https://www.khilonajunction.com/`, 4 s after load: **0** requests to googletagmanager.com, google-analytics.com, facebook.net/facebook.com/tr, clarity.ms, doubleclick or googleadservices. `google_tag_manager` absent. `fbq` is the stub. `dataLayer` holds only `consent default` (all denied) and `ads_data_redaction`. 71 requests in total.

**After consent was not exercised on production.** Clicking "Accept all" on the live site would send a real page view to the owner's GA4 and Meta, and write a consent record to the production database. Post-consent behaviour is covered by `lib/__tests__/consent-analytics.test.ts` (purchase deduplication, consent gating, one pixel init, analytics-only keeps Meta silent, a stale or corrupt choice is ignored). Those tests pass in this session's run.

## The business consequence of the 30 Oct change

Commit `7e8995fe` removed the first-visit prompt. Visitors who never open "Cookie settings" in the footer stay essential-only, so **GA4, Google Ads and Meta now receive data from almost no visitors**. This complies with "never fire before consent", but it means:

- GA4 organic revenue, conversion rate and funnel reports will be near-empty from 30 Oct.
- Meta and Google Ads optimisation lose conversion signals.

**Owner decision required** (I have not changed this):
- **A. Keep as is:** no prompt, near-zero analytics. Use server-side order data for revenue reporting.
- **B. Compact non-blocking bar:** one line at the bottom on first visit ("We use optional analytics cookies — Accept / Essential only / Settings"). It does not cover content and does not block scrolling or tapping. Recommended if you want measurement.
- **C. Load analytics without consent:** **not recommended without legal advice** under India's DPDP Act 2023 and its rules; and if any EU or UK visitors are targeted, this is clearly non-compliant there.

Whichever you choose, keep "Cookie settings" in the footer. The current code already does.

## Skip link

The same commit deleted the "Skip to main content" link. It is **restored** (`components/layout/SkipLink.tsx`) using `:focus-visible`, so it no longer appears after taps or clicks. Verified on a local production build: hidden on load (1×1, clipped); the first Tab shows it at top-left, 170×36, #FFD500 on #111827 (about 13:1 contrast); Enter moves focus to `<main id="main-content">`; programmatic focus leaves it hidden. Test: `components/layout/SkipLink.test.tsx`.

## Not verifiable here

GA4 property configuration, conversion settings, Google Ads conversion actions, and GTM container contents (the Meta Custom HTML tag should still be deleted inside GTM), plus server-side deduplication with Meta CAPI (none is built). All need account access.
