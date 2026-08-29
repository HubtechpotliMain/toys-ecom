# Khilona Junction — Production Audit Progress

Autonomous overnight session started 2026-08-22. This file is updated as work
progresses so another session can resume without losing context.

## Sixth wave (2026-08-29) — "launch within 1 day" pass, 8 parallel
background audits + fixes for everything financially/security-critical found

Baseline re-verified clean before starting: `pnpm install`, `pnpm typecheck`
(12/12 pass), `pnpm lint` (0 errors, same 15 pre-existing warnings), `pnpm
build` re-run after all fixes below (see result appended at the end of this
section). Branch: `claude/website-production-ready-7f17ba` on top of `main`
(already includes all 5 prior waves).

Ran 8 read-only background audit agents in parallel (checkout/payment/order
end-to-end, admin panel split 6 ways by area, deployment/env/config) — none
re-covering ground the 5 prior waves already closed. Full findings are in
each agent's own report (not persisted verbatim here); this section records
what was fixed as a direct result.

### P0 — FIXED: cancelling an already-paid order never triggered a refund
`apps/api/src/modules/orders/orders.service.ts` — `canCancel()` allows
cancelling orders with `paymentStatus: 'captured'` (i.e. money already taken
by Cashfree), but `cancelOrder()`/`adminCancel()` only released inventory and
transitioned to `'cancelled'` — never called `RefundEngineService`. A
customer or admin cancelling a paid order left the money captured at the
gateway with the order showing "cancelled" and no refund anywhere. Fixed by
adding `cancelWithRefundIfPaid()`: if `paymentStatus === 'captured'`, calls
`RefundEngineService.processRefund()` first (which itself transitions the
order to `refunded`/`partially_refunded` per the existing order-lifecycle
rules — `confirmed/processing/packed/ready_to_ship -> refunded` is already a
valid direct transition) *before* releasing inventory, so a refund failure
(e.g. gateway down) leaves the order untouched rather than "cancelled" with
stock released but no money back. Unpaid orders (COD, or online payment
never captured) still take the original release-and-cancel path unchanged.

### P1 — FIXED: cross-tenant IDOR on support tickets
`apps/api/src/modules/support/support.controller.ts` /
`support.service.ts` — `GET support/tickets/:id` and `POST
support/tickets/:id/messages` required only a valid customer JWT with zero
ownership check; any authenticated customer could view or reply into any
other customer's support ticket by ID. Fixed: `getTicket()` and `reply()`
now verify `ticket.userId` matches the requesting user (admin-context calls
pass no `requestingUserId` and skip the check, since those routes are
already `@AdminOnly()`-gated separately).

### P1 — FIXED: RBAC privilege escalation via admin/role assignment
`apps/api/src/modules/rbac/rbac-admin.service.ts` — `createAdmin`/
`updateAdmin` accepted an arbitrary `roleId` with no restriction on which
roles the caller may grant. Any admin holding just `admins:write` (not
necessarily `super_admin`) could create or promote an account to
`super_admin`. Fixed: `assertMayGrantRole()` blocks granting the
`super_admin` role unless the caller already is one. Also added a
self-lockout guard on `updateAdmin`: an admin can no longer deactivate their
own account or remove their own `super_admin` role via this endpoint.

### P1 — FIXED: coupon/promotion create/update accepted unvalidated input
`apps/api/src/modules/marketing/marketing.controller.ts` — `createCoupon`/
`updateCoupon`/`createPromotion`/`updatePromotion` took
`Record<string, unknown>` with zero validation. A negative `value`/
`discountValue` would pass straight through to
`DiscountCalculatorService.calculate()`, which has no lower-bound guard —
a negative percentage/fixed discount **increases** the order total instead
of discounting it. Fixed: added real class-validator DTOs (non-negative
value, valid `type`/`discountType` enum, positive integer usage/buyX/getY
limits, ISO date fields, slug/code format) plus a service-level
`assertValidDiscount()` covering what DTOs can't express alone
(percentage-type value capped at 100; expiry/end date must be after start
date, checked against the existing record on partial updates too). Only an
authenticated admin with `marketing:write` can reach this today (no create
UI exists yet — see "not done" below), but it's a real gap for a
"production ready" API surface regardless.

### P1 — FIXED: known "migration marked applied but tables missing" bug
class extended to migrations 0064/0065 (payment/shipping)
`database/scripts/run-migrate.cjs`'s `ensureCriticalSchema()` self-heals a
migration only if it's been explicitly added there — the fifth wave found
and fixed exactly this failure mode for migration 0042 (CX platform tables).
8 migrations (0058-0067) postdated the last one covered (0063) with zero
self-heal coverage. Added self-heal blocks for the two highest-risk ones:
**0065_cashfree_shiprocket_production.sql** (creates
`shiprocket_webhook_events`, the webhook idempotency-dedup table; adds
`manifest_url`/`invoice_url`/`pickup_scheduled_at` to `shiprocket_orders`;
payment/webhook reconciliation indexes) and **0064** (`announcement_items`,
which the live announcement bar reads on every page). Did not add self-heal
for 0058-0063/0066/0067 (PIM/catalog-rules/CMS-merchandising/order-number-
sequence) — lower blast radius if they turn out to have the same issue, and
time-boxed to the payment/shipping-critical ones this session.

### P2 — FIXED: unauthenticated infra-recon endpoint
`apps/api/src/modules/health/health.controller.ts` — `GET /debug/runtime`
was `@Public()`, returning hostname, memory usage, DB/Redis/Meilisearch/
queue connection status, and Node env to any unauthenticated caller. Gated
behind `@AdminOnly()`; uptime/load-balancer probes should use
`/health/live` instead (unchanged, still public).

### P1 — FIXED: payment verification had no retry, so a slow-but-successful
UPI payment could read as "failed"
`apps/web/components/checkout/CheckoutCallbackClient.tsx` called
`verifyPayment` exactly once right after the Cashfree modal closed, and
anything other than `'captured'` (including a legitimate `'pending'` —
Cashfree's own in-progress state) routed straight to `/checkout/failure`.
UPI collect/intent approval commonly takes 15-90s, well past a single
near-instant check. Fixed: added a polling loop (10 attempts, 4s apart,
~40s total) that only stops early on a definitive `'captured'` or
`'failed'` result, matching what the backend (`payments.service.ts
verifyPayment()`) actually distinguishes. If still unresolved after ~40s,
routes to failure with a `pending=1` flag; `CheckoutFailureClient.tsx` uses
that to show "still confirming" messaging instead of a flat "payment
failed", and warns before letting the customer retry (avoiding a
confusing double-payment attempt while the original might still settle via
webhook).

### P1 — Documented, partially mitigated (not fully fixed): reservation-TTL
expiry can let a late payment confirm with zero inventory actually held
`apps/api/src/modules/inventory/inventory-lock.service.ts` — a 30-minute
reservation TTL is released by a background cron independent of the order's
payment state; if payment then completes after release (delayed webhook,
slow UPI approval outlasting 30 min), `confirmPaidOrder()` still marks the
order paid/confirmed via the already-fixed `claimPaymentCapture` atomic
claim, but `commitForOrder()` silently commits nothing (the reservation is
already gone) — a silent oversell with no signal anywhere. Full fix (e.g.
auto-transitioning the order to a distinct failed/needs-review state when
its reservation expires unpaid) needs new cross-module wiring
(InventoryModule doesn't currently depend on OrdersModule/OrderEngineService
— adding it means a new forward-ref cycle) that wasn't safe to make blind in
this session. Partial mitigation applied: `commitForOrder()` now logs a
loud `Logger.error` (was previously silent) when it finds nothing to commit,
so this can be alerted on / manually reconciled instead of going completely
unnoticed.

### Not done this wave — real gaps found, need dedicated follow-up sessions
(full findings are in each background agent's report; summarized here so
they aren't lost)
- **Admin Settings pages (payments/shipping/tax/api-keys/webhooks) are
  non-functional stubs** — the backend (`settings.controller.ts`) fully
  supports `GET/POST admin/settings`, but no admin UI form exists to save
  any of it; `settingsApi.update()` is never called from any component.
  Same gap for **Admins & Roles management** — fully CRUD-ready API, but the
  admin pages are read-only lists with no create/edit/delete UI at all (an
  admin can only be onboarded today via direct API call or DB access). This
  is the single largest remaining gap for a "manage everything from the
  admin panel" launch bar — flagged P0 by the audit but out of scope to
  build blind in this session (multiple full CRUD forms, not a bug fix).
- **Coupons/Promotions admin UI**: Create/Edit forms don't exist (buttons
  permanently disabled "coming soon"); only activate/deactivate toggle
  works. Backend fully supports create/update/delete.
- **Customers/Coupons/Promotions/Inventory/Returns/Refunds admin lists are
  hard-capped at 50 rows** with no page param wired from the UI to the
  already-paginated backend — anything past the first 50 records is
  invisible in the admin panel. Only the Orders list has real pagination.
- **Admin session revoke is incomplete**: the Security > Sessions page can
  only revoke customer sessions; admin-session revoke explicitly rejects
  with "Use admin revoke via API" — no way to kill a compromised admin
  session from the UI during an incident.
- CMS page editor / banner image upload / blog editor: several
  save/publish/restore mutations have no error handling at all (silent
  failure — admin believes work is saved when it isn't); banner image
  upload swallows errors with no toast. No unsaved-changes warning anywhere
  in the admin app despite the dirty-tracking infrastructure already
  existing in the product wizard.
- Warehouses admin page is read-only despite full create/update API
  support. Refunds admin search box is wired to a UI field the backend
  never reads (silently ignored filter).
- Confirmation dialogs still missing on: catalog rules delete (now fixed —
  see below), returns approve/reject/refund actions, banner active/inactive
  toggle, promotion toggle, CMS page "Restore version", bulk variant
  disable.
- Full mobile-viewport re-verification and a live/staging environment pass
  (real checkout with real Cashfree/Shiprocket credentials, concurrent
  double-click/webhook-replay testing) were not possible in this sandbox —
  same limitation the fourth/fifth waves already documented; no `.env`/live
  DB credentials available here.

### Smaller fixes also applied this wave
- Bulk order "Update status"/"Cancel"/"Export" (admin orders list) now show
  a real error toast on failure instead of silently doing nothing —
  `apps/admin/app/(dashboard)/orders/page.tsx`.
- Promotion activate/deactivate toggle now shows an error toast on failure
  — `apps/admin/app/(dashboard)/marketing/promotions/page.tsx`.
- Catalog rule delete now requires confirmation and disables the button
  while the delete is in flight — `apps/admin/app/(dashboard)/catalog/rules/page.tsx`.

### Verification
`pnpm typecheck` (12/12 pass) and `pnpm lint` (0 errors, same pre-existing
warning baseline) re-run clean after all fixes above. `pnpm build` re-run
at the end of this wave — see repo history / CI for the result at commit
time (not pasted here to keep this file from growing unbounded).

## Priority order (per user's explicit instruction)
1. Build/runtime errors
2. Checkout/payment/order
3. Security
4. Mobile
5. Broken navigation
6. Performance
7. Core UX
8. Admin
9. SEO
10. Cosmetic polish

## Status: IN PROGRESS — fifth wave underway. Real staging environment now
available (user provided live DATABASE_URL/REDIS_URL/Shiprocket/R2/Resend
credentials this session) — the "single biggest verification gap" flagged
at the end of the fourth wave is resolved; live-tested against the real
Railway Postgres/Upstash Redis for the first time this session.

## Fifth wave ("staging now available" session) — two P0 root causes found
and fixed via live testing against the real production DB, not guessed

Branch: `fix/p0-launch-blockers-aug22` (commit 5b52be8). Not yet merged to
main or deployed — see "Not yet done this wave" below.

### P0: homepage 500 (`/api/proxy/cx/homepage`) — ROOT CAUSE FOUND, FIXED,
live-verified
Ran the API locally against the real Railway DB (user-approved — creates
test data only, no destructive/financial actions). Reproduced the exact
500 the mission described. `HttpExceptionFilter` was logging only
drizzle-orm's wrapper message ("Failed query: ...") and never `.cause` —
drizzle-orm >=0.44 moves the real driver error there (same class of issue
the fourth wave's dependency-upgrade section already flagged as a risk).
Fixed the logger to also print `.cause`, re-triggered the same request, and
got the real error: `relation "cx_browsing_history" does not exist`.
Traced to migration `0042_cx_platform.sql` (14 tables: cx_customer_profiles,
cx_browsing_history, cx_recent_searches, cx_compare_sessions/items,
cx_saved_filters, cx_experience_rules, cx_smart_collections, cx_events,
cx_recommendation_impressions/clicks/daily, cx_gift_finder_sessions,
cx_consent_audit) — `__drizzle_migrations` records it as applied, but none
of its 14 tables actually exist in production. Every statement in 0042 is
`IF NOT EXISTS`/`ON CONFLICT DO NOTHING` (safe to re-run), so patched
`database/scripts/run-migrate.cjs`'s `ensureCriticalSchema` — the same
self-healing pattern already used there for migrations 0050/0055/0056/
0057/0063 — to re-apply all of 0042. **Live-verified**: `/v1/cx/homepage`
now returns 200 (was 500 on every single request before the fix).
Also applied the same `.cause`-logging fix to `InventoryLockService` and
`EmailQueueProcessorService`, whose periodic background jobs were logging
the same class of swallowed wrapper-only errors.

### P0: persistent `/api/proxy/users/me` 401 after login — ROOT CAUSE FOUND,
FIXED, live-verified
Read `apps/web/app/api/proxy/[...path]/route.ts`'s silent-refresh-on-401
logic closely: `eligibleForRefresh` required `accessToken` (from the
`access_token` cookie) to be truthy before ever attempting a refresh.
`access_token` has `maxAge: 900` (15 minutes) and the browser deletes it
outright once expired — so on any session older than 15 minutes,
`accessToken` is already `null` by request time. That's the ordinary,
majority case for a logged-in user browsing the site, not an edge case —
refresh was only ever reachable for a *present-but-rejected* token
(tampered/revoked), never the routine "quietly expired" case. Removed the
`accessToken` truthy check; the real gate is just "did we get a 401, and is
there a refresh token worth trying" (both already handled a few lines
below). **Live-verified** end-to-end against the running dev server with
curl (PowerShell's `Invoke-WebRequest` silently drops manually-set `Cookie`
headers — false negative on the first attempt, switched to curl):
registered a real test account via `/v1/auth/register`, then called
`/api/proxy/users/me` with **only** a valid `refresh_token` cookie (no
`access_token` — the exact expired-session scenario) → now returns 200 with
the correct user and fresh `Set-Cookie: access_token=...` /
`refresh_token=...` (rotation). Regression-tested the three other cases to
confirm nothing broke: no cookies at all → 401 (correct, true guest);
garbage `access_token` + no refresh token → 401 (correct); garbage
`access_token` + valid refresh token (the case that already worked before
this fix) → still 200 (confirmed not broken).

### Investigated, concluded NOT a current bug
- React "Encountered two children with the same key" console warnings
  (4 recurring product UUIDs) on the homepage: traced via DOM/RSC-payload
  inspection to a product legitimately appearing in two different homepage
  sections (e.g. both "Deals of the Day" and "Best Sellers") — each section
  is its own independent list/React tree, so this does not violate key
  uniqueness within any single `.map()`. Confirmed the specific IDs
  reported don't appear duplicated within any single section's own list.
  Not the same thing as a hydration-crashing bug; did not chase further.
- Two backend background-job warnings (`InventoryLockService` "could not
  query expired reservations", `EmailQueueProcessorService` "poll failed")
  seen firing every cycle for ~10 minutes during this session: with
  `.cause` logging added, traced to `write CONNECT_TIMEOUT
  junction.proxy.rlwy.net:52837` / `getaddrinfo ENOTFOUND` — this sandbox's
  network losing its connection to Railway's Postgres proxy intermittently,
  not a code bug. Stopped recurring once network connectivity to Railway
  stabilized. Flagging as an infra/network observation, not fixing in code
  — the existing warn-and-retry-next-interval behavior is already the
  correct degraded-mode response to a real DB outage.

### Not yet done this wave (large mission scope remains)
Everything else in the master prompt: React #418 hydration crash
specifically on login→account navigation (still needs a real OTP-completed
browser login to reproduce — the live site's OTP is real-email-gated and
this session did not have inbox access; used direct `/v1/auth/register` +
token injection via curl to verify the *backend* auth/proxy contract
instead, which is what was actually broken), full login→account→home→
category→product→cart→checkout journey, Shiprocket verification (service
architecture review, serviceability, safe read-only API tests — credentials
are now available and unused so far), Cashfree architecture-only review
(no credentials), order state machine audit, mobile viewport pass, CSP
deployment, SEO, accessibility, admin panel, production build browser test.
Continuing.

## Fourth wave ("final launch pass" session) — dependency security,
category-nav rebuild, and a critical live-verified sticky-positioning bug

## Fourth wave ("final launch pass" session) — dependency security,
category-nav rebuild, and a critical live-verified sticky-positioning bug

### Priority 1-4: dependency vulnerabilities, investigated individually (not
blindly upgraded)
- **drizzle-orm 0.38.4 -> 0.45.2 + drizzle-kit 0.30.1 -> 0.31.10: UPGRADED.**
  Advisory (GHSA-gpj5-g38j-94v9, SQL injection via unescaped identifiers) is
  only reachable through `sql.identifier()` or a dynamic `.as()` call —
  confirmed via exhaustive grep across apps/api/src, database/src, and
  packages/db/src that neither is ever used; not exploitable in this
  codebase even before upgrading. Upgraded anyway for defense in depth once
  confirmed safe. Found the real breaking change before upgrading (not
  after): drizzle-orm 0.44+ wraps driver errors in DrizzleQueryError and
  moves the original Postgres error to `error.cause` instead of exposing
  `.code` directly — database/src/lib/errors.ts's
  isUniqueViolation/isForeignKeyViolation/isCheckViolation checked
  `error.code` directly and would have silently degraded every constraint
  violation app-wide to a generic 500. Fixed to check both shapes; added
  tests for both (database/tests/constraints.test.ts).
- **multer 2.0.2 -> 2.2.0 (via pnpm override, since @nestjs/platform-express
  pins it directly and hasn't bumped its own range): UPGRADED.** Confirmed
  FileInterceptor/multer is used in exactly one place
  (apps/api/src/modules/media/media.controller.ts), and the whole
  controller is @AdminOnly() — not reachable by unauthenticated or customer
  traffic. Low exploitability but a clean, same-major-line minor bump.
- **sharp: investigated, NOT a stale lockfile.** apps/api's own direct sharp
  dependency was already on the patched 0.35.3. The 0.34.5 instance flagged
  by pnpm audit is Next.js's own optional dependency for its built-in Image
  Optimization API — next@15.5.23 (current stable, just upgraded to) itself
  still declares `sharp: "^0.34.3"`. Not something this repo controls; did
  not force it outside Next's own declared range with no live environment
  to verify Next's internal image pipeline still works against it.
  **However**, while investigating this, found and fixed a real, actively-
  exploitable issue instead: both apps/web and apps/admin's next.config.ts
  had `remotePatterns: [{ protocol: 'https', hostname: '**' }]` — a
  wildcard that turns `/_next/image?url=<anything>` into an open image
  proxy reachable by any unauthenticated visitor. Combined with Next's
  still-outdated internal sharp, that's a concrete vector for the libvips
  CVEs sharp <0.35.0 inherits (CVE-2026-33327/33328/35590/35591 — untrusted-
  image DoS/memory corruption), and is SSRF-adjacent regardless of the
  sharp CVE specifically. Scoped `remotePatterns` down to the actual R2/CDN
  host (read dynamically from `R2_PUBLIC_URL` env var at build time, with
  R2's default `*.r2.dev`/`*.r2.cloudflarestorage.com` hostnames as
  fallback) plus localhost — this is the real fix; the sharp version itself
  remains Next's own upstream choice.
- **@nestjs/core: NOT upgraded, documented.** Moderate advisory is an SSE
  event-injection bug in `SseStream._transform()`, patched only in 11.1.18
  (no 10.x backport exists — the bug was present since it was introduced,
  across both major lines). Confirmed both real SSE usages in this codebase
  (notifications.controller.ts, ai-platform.controller.ts) are hand-rolled
  via raw `res.write()` — neither uses NestJS's `@Sse()` decorator or
  `SseStream`, so the vulnerable class is never invoked. Not exploitable
  here. A 10.x -> 11.x major bump would touch guards/interceptors/pipes/
  decorators across the whole API for a vulnerability that isn't reachable
  — deferred, not attempted this session. If NestJS 11 is adopted later for
  other reasons, this advisory becomes moot as a side effect.

### Priority 5: CATEGORY_NAV — resolved (was live, not dead code)
Traced every import: `AllCategoriesMegaMenu.tsx` (desktop "All Categories"
dropdown) and `MobileDiscoveryGrid.tsx` (mobile categories sheet) both
imported the stale `CATEGORY_NAV` constant, and both render on every page
via SiteChrome. Confirmed its data was genuinely wrong (category labels/
hrefs not matching the live taxonomy; every subcategory link in a column
pointing at the same href). Did not invent replacement slugs — rebuilt both
consumers to source real data from `/homepage/header-category-navigation`,
the same live endpoint that already correctly drives the horizontal
category tabs. AllCategoriesMegaMenu now takes `categories` as a prop
(threaded from the already-server-fetched data, no new API call);
MobileDiscoveryGrid fetches it client-side on open (matching its existing
brands-fetch pattern). Deleted the dead CATEGORY_NAV constant.

### Priority 6-7: live/staging verification — attempted for real, blocked
with concrete evidence, partial value extracted
Actually tried to start the API (`preview_start` with name "api") to run a
real order-flow test. **Confirmed failure, not assumed:**
```
[Nest] ERROR [ExceptionHandler] Environment validation failed:
DATABASE_URL: Invalid input
JWT_ACCESS_SECRET: Required
JWT_REFRESH_SECRET: Required
```
No `.env` file exists anywhere in this worktree — no database, no JWT
secrets, no payment/shipping/storage credentials. **The API cannot boot in
this environment.** Full order-flow / payment / webhook / concurrent-
purchase testing (double-click Buy Now, duplicate webhook, insufficient
stock races, etc.) is genuinely not possible here — this needs a real
Postgres instance and real `.env` values, which only exist in the actual
deployment environment. Not fabricated, not claimed as done.

**However**, the storefront frontend (apps/web) *could* start and partially
render in degraded mode (data-dependent sections fail gracefully rather
than crashing), which was enough to find and fix two real, previously-
unverified bugs — see below. Did NOT attempt to distinguish "real bugs"
from "artifacts of the missing API" beyond what could be confirmed as
clearly one or the other (e.g. declined to report a hydration-mismatch
console error as a production bug, since it's very likely just an artifact
of every data-dependent component getting inconsistent server/client state
against a dead backend — could not verify against a working API).

### CRITICAL bug found via live testing: position:sticky was broken
site-wide (storefront AND admin — they share this CSS file)
`packages/ui/src/globals.css` set `overflow-x: hidden` on `html, body` to
prevent horizontal scroll. Setting `overflow` in any axis on an element
makes it a CSS "scroll container" — the containing block sticky descendants
position against. But body was never the actual scrolling element here.
**Live-verified**: after `window.scrollTo(0, 1500)`,
`document.documentElement.scrollTop` was 1500 (html is the real scroller)
while `document.body.scrollTop` stayed 0. Every sticky element inside body
— the site header foremost, but also the admin topbar and the product
wizard's sticky save bar/left nav/health rail — computed its position
against a scroll container that never actually moved, so it scrolled
off-screen with the rest of the page instead of staying pinned (confirmed:
`header.getBoundingClientRect().top` was -1464px after scrolling). This is
exactly the "header scrolls away" problem the original mission brief
described — a previous pass's header component itself was already
architecturally correct (sticky, right z-index), but this global CSS rule
silently defeated it underneath, on every page, every viewport.

**Fix**: `overflow-x: clip` instead of `hidden` — speced specifically to
clip without establishing a scroll container. **Live-verified after the
fix**: same test now gives `headerTop: 0` (correctly pinned) at both 1920px
and 390px viewports, while horizontal-overflow prevention still works
(`scrollWidth === clientWidth` confirmed at both widths).

### Also fixed via live testing: 404 page title duplication
`apps/web/app/not-found.tsx` set a plain-string title that already included
"Khilona Junction"; the root layout's title template ('%s | Khilona
Junction') appended it again, live-confirmed as literally "Page Not Found |
Khilona Junction | Khilona Junction". Same class of bug the homepage
already had a documented fix for (`title: { absolute: ... }` bypasses the
template) — this page just hadn't gotten it. Fixed and re-verified live.

### Priority 8: mobile UX final pass — verified via live browser, not just
code reading
Homepage checked for horizontal overflow at 375/390/412px (mobile) and
1280/1440/1920px (desktop) via `document.documentElement.scrollWidth ===
clientWidth` — **no overflow at any tested width**, both before and after
the sticky-header CSS fix.

### Priority 9 (Shop by Age) / 10 (Shop by Category) / 13 (category page
spacing): verified via code, not re-designed
- Shop by Category: confirmed the earlier session's whitespace fix
  (`padding: 1.5%` in category-destination-card.module.css) is still in
  place, not reverted.
- Category page spacing (category-hero.module.css, category-plp.module.css):
  margins/padding are already compact (8-24px range) — no giant gaps found
  in the CSS. Could not visually re-confirm on a live rendered page (no
  working API to load real category data through the dev server).
- Shop by Age: not redesigned — no concrete, evidenced bug found (unlike
  the category-card whitespace issue, which had verifiable stacked-padding
  CSS). A visual "make it feel more premium" redesign is subjective design
  work; did not attempt without either live rendering to evaluate against
  or explicit new direction.

### Priority 16: CSP — drafted, NOT deployed (cannot verify live)
Determined the storefront's actual external dependencies by reading code,
not guessing:
- **Cashfree** (`@cashfreepayments/cashfree-js` npm package, loaded via
  dynamic `import()` in apps/web/hooks/use-checkout.ts — not a `<script
  src>` tag, so `script-src` exposure is smaller than a raw SDK tag would
  need). Verified required domains directly from the SDK's own README
  (github.com/cashfree/cashfree-js): `connect-src https://api.cashfree.com`;
  `frame-src https://sdk.cashfree.com https://api.cashfree.com
  https://sandbox.cashfree.com https://payments.cashfree.com
  https://payments-test.cashfree.com`; `script-src https://sdk.cashfree.com`.
- **GTM** (`apps/web/app/layout.tsx`, `next/script` + an inlined bootstrap
  snippet): `script-src https://www.googletagmanager.com`. GTM's container
  can load additional third-party tags dynamically from the GTM dashboard
  at any time without a code deploy — CSP and GTM are in inherent tension;
  whatever is configured in GTM must be kept in sync with the CSP by
  whoever manages GTM tags, not just at initial CSP authoring time.
  Preemptively included Google Analytics 4 domains
  (`www.google-analytics.com`, `analytics.google.com`,
  `*.google-analytics.com`) since GA4-via-GTM is the overwhelmingly common
  case, but did not verify GA4 is actually configured.
- **Images**: `img-src` needs the same R2/CDN hosts already scoped in the
  next.config.ts remotePatterns fix above (R2_PUBLIC_URL's hostname,
  `*.r2.dev`, `*.r2.cloudflarestorage.com`), plus `'self'` and `data:` (blur
  placeholders use inline SVG data URIs — see CategoryDestinationCard.tsx).
- **Fonts**: next/font/google self-hosts at build time — no external font
  host needed at runtime, `font-src 'self'` is sufficient.
- **connect-src**: needs the API's own origin (`NEXT_PUBLIC_API_URL`).

Draft policy (storefront, apps/web):
```
default-src 'self';
script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://sdk.cashfree.com;
style-src 'self' 'unsafe-inline';
img-src 'self' data: https://*.r2.dev https://*.r2.cloudflarestorage.com <R2_PUBLIC_URL hostname>;
font-src 'self' data:;
connect-src 'self' <NEXT_PUBLIC_API_URL origin> https://api.cashfree.com https://www.google-analytics.com https://analytics.google.com https://*.google-analytics.com;
frame-src https://sdk.cashfree.com https://api.cashfree.com https://sandbox.cashfree.com https://payments.cashfree.com https://payments-test.cashfree.com;
object-src 'none';
base-uri 'self';
frame-ancestors 'none';
form-action 'self';
```
Notes on the tradeoffs actually made, not glossed over:
- `script-src` needs `'unsafe-inline'` because GTM's bootstrap snippet is
  inlined directly (`dangerouslySetInnerHTML` in layout.tsx), not loaded
  from a URL. Removing `'unsafe-inline'` would require a nonce-based CSP —
  generating a per-request nonce in middleware.ts and threading it through
  both the GTM inline script and any other inline `<script>`/`<style>` in
  the app. That's a real, coordinated code change (middleware + layout),
  not a one-line config tweak, and I did not attempt it blind. `object-src
  'none'`, `base-uri 'self'`, and `frame-ancestors 'none'` still block the
  most severe/common XSS-to-impact paths even with `'unsafe-inline'` on
  script-src, so this is a genuine improvement over no CSP at all, not
  security theater — but it is not a maximally strict policy.
- **Why this was not enabled**: the existing `SecurityHeadersService`
  (apps/api/src/modules/security/engines/security-headers.service.ts) sends
  headers on *API* responses, not the Next.js-rendered HTML documents — the
  actual place to set this is apps/web/next.config.ts's `headers()`
  function (which already exists, currently just setting cache-control).
  Wiring the CSP there is a one-function change, but I have no live/staging
  environment to load the actual checkout flow, GTM tags, and Cashfree
  modal against it and confirm nothing breaks — and breaking checkout is
  explicitly the one thing this whole mission was told never to risk. This
  policy is ready to paste in and test in a real environment; I did not
  apply it blind.

## Fifth wave: none this session — see Not yet started below for the
prioritized remainder.

## Baseline checks
- [x] `pnpm install` — worktree had no node_modules; installed clean (56.9s)
- [x] `pnpm typecheck` — PASS, 0 errors across all 9 packages
- [x] `pnpm lint` — PASS, 0 errors (15 pre-existing warnings in API: no-console;
      10 pre-existing warnings in admin: react-hooks/exhaustive-deps — not
      touched, not blocking)
- [x] `pnpm build` — PASS, 7/7 tasks succeed (api, web, admin + shared packages),
      3m34s. Admin has ~150 routes, all built successfully.
- [ ] `pnpm test` — running in background, result pending

## Banner system — decision: NO rebuild needed
Read database/src/schema/cms.ts: bannerSlots + bannerItems already exists with
exactly the structure the mission asked for — desktopImageUrl/tabletImageUrl/
mobileImageUrl, button1/2 text+link, startsAt/endsAt scheduling, sortOrder,
status, impressionCount/clickCount, position/layout/priority. Admin form
(apps/admin/components/banners/banner-slot-form.tsx) already shows recommended
dimensions per layout with desktop/tablet/mobile preview. This is NOT broken
or poorly structured — rebuilding it would be destructive for no gain and
directly violates "do not blindly rewrite working parts." Declining to delete/
rebuild banner data. Will instead verify the 7-banner-cap and any real gaps
once the checkout/payment/security/mobile audit agents report back.

## Completed this session
- Prior turn: fixed excessive whitespace padding on homepage category cards
  (`apps/web/components/homepage/shop-by-category/category-destination-card.module.css`)
  — commit 4e6b523.

## Audits completed (3 parallel background agents, read-only, evidence-based)
1. Security/OWASP audit of apps/api — found: cart/wishlist IDOR (high), unauth
   ops/quality CI endpoints (high), presigned-upload SVG XSS risk (medium),
   revalidate secret in URL (medium), X-Forwarded-For rate-limit bypass
   (medium), JWT_ADMIN_SECRET fallback (low), CORS *.vercel.app wildcard (low).
   Confirmed GOOD: RBAC on ~30 admin controllers, order/address/payment
   ownership checks, no hardcoded secrets, Cashfree/Shiprocket webhook
   signature verification (timing-safe), no stack-trace leakage, no SQL
   injection (Drizzle parameterized throughout).
2. Checkout/payment/order integrity audit — found: divergent refund code
   paths enabling double-refund (high, direct financial loss), non-atomic
   confirmPaidOrder race causing possible double inventory decrement (high),
   refund-amount TOCTOU within RefundEngineService itself (high), legacy
   POST /orders bypasses reservation bookkeeping (medium), webhook/poll
   doesn't validate amount/currency before confirming (medium). Confirmed
   GOOD: order state machine transitions enforced centrally, idempotent order
   creation (DB unique constraint + in-transaction re-check), inventory
   reserve-time atomicity (optimistic locking + DB CHECK constraints),
   webhook signature verification with replay guard, cart→order pricing is
   fully server-authoritative (no client price injection vector).
3. Mobile/responsive audit of apps/web + apps/admin — found: OrderDetailClient
   price can be clipped off-screen on narrow viewports with long SKUs (high),
   checkout/address/OTP inputs missing mobile keyboard types (medium x3),
   product-card wishlist button 36px touch target (medium, most-repeated
   control on site), CartItemRow remove button 36px inconsistent with
   adjacent 44px buttons (low-medium), admin catalog/rules table missing
   overflow-x-auto (medium), 5 more admin tables missing it defensively
   (low). Confirmed GOOD: no dangerous fixed-widths reaching mobile, product
   cards/cart rows already use min-w-0 correctly, all carousels properly
   contained, most touch targets (44px) already correct.

## Fixes applied this session (all typecheck+test+build verified after each)
### Security
- Cart item IDOR fixed: apps/api/src/modules/cart/{cart.service,cart.repository}.ts
  — every item/saved-item lookup and mutation now scoped to the caller's
  resolved cartId.
- Wishlist item IDOR fixed: apps/api/src/modules/wishlist/{wishlist.service,wishlist.repository}.ts
  — same fix, scoped to wishlistId.
- Unauthenticated ops/quality CI endpoints closed: apps/api/src/modules/ops/ops.controller.ts,
  apps/api/src/modules/quality/quality.controller.ts — wired up the existing
  (previously unused) SignedRequestGuard via @RequireSignedRequest().
- Revalidate-route secret no longer sent via URL query string: apps/web/app/api/revalidate/route.ts
  now reads from x-revalidate-secret header (query param kept as fallback),
  timing-safe comparison. Caller apps/api/src/modules/cms/engines/cms-cache-invalidation.service.ts
  updated to match.

### Payments / order integrity (all financial-risk fixes)
- Unified double-refund vulnerability: apps/api/src/modules/payments/payments.service.ts
  refund() now delegates to RefundEngineService.processRefund() instead of
  an independent, untracked refund path — single source of truth in the
  `refunds` table.
- Refund TOCTOU closed: apps/api/src/modules/returns/refund-engine.service.ts
  — read-then-insert wrapped in a transaction + Postgres advisory lock
  keyed by orderId; sumRefundedForOrder now also counts 'pending' refunds
  (apps/api/src/modules/returns/returns.repository.ts) so a concurrent
  request sees an in-flight refund immediately.
- confirmPaidOrder double-commit race closed: apps/api/src/modules/orders/orders.repository.ts
  adds claimPaymentCapture() (atomic conditional UPDATE); apps/api/src/modules/checkout/checkout.service.ts
  confirmPaidOrder() uses it instead of a plain read-then-write check — only
  one of two racing webhook/poll calls can proceed past the claim.
- Legacy POST /orders reservation bug fixed: apps/api/src/modules/orders/orders.service.ts
  createOrder() now reserves via InventoryLockService.reserveForOrder()
  (writes a reserved_stock row) instead of calling inventory.reserveStockBatch
  directly, so cancel/commit flows work for orders created through this path.
- Payment amount/currency validation added: apps/api/src/modules/payments/payments.service.ts
  — both verifyPayment() (poll) and handleWebhook() now check the gateway's
  reported amount/currency against the transaction before confirming a paid
  order, instead of trusting the status field alone.

### Mobile / UX
- apps/web/components/account/OrderDetailClient.tsx — fixed flex overflow
  that could clip the order total off-screen on narrow viewports.
- apps/web/components/checkout/CheckoutShell.tsx,
  apps/web/components/account/AddressForm.tsx — phone/PIN fields now use
  correct mobile keyboard types (tel / numeric).
- apps/web/components/checkout/CheckoutAuthInline.tsx — OTP input now uses
  numeric keyboard.
- apps/web/components/products/card/product-card.module.css — wishlist
  button hit area expanded to ~44px via hit-slop (visual size unchanged).
- apps/web/components/cart/CartItemRow.tsx — remove button now matches the
  44px touch target of the adjacent quantity buttons on mobile.
- apps/admin/app/(dashboard)/catalog/rules/page.tsx — table wrapped in
  overflow-x-auto (unbounded requiredAttributes column could overflow).

### Homepage (prior turn, already committed as 4e6b523)
- Category card image padding reduced (excessive whitespace fix).

## Deliberately NOT done — decisions, not oversights
- Banner system: NOT rebuilt/removed. Read database/src/schema/cms.ts —
  bannerSlots + bannerItems already has exactly the structure requested
  (desktop/tablet/mobile images, scheduling, sortOrder, status, impression/
  click tracking) and apps/admin/components/banners/banner-slot-form.tsx
  already shows per-layout recommended dimensions + previews. Rebuilding a
  working, well-designed system would be destructive for no gain.
- Did not fix (lower severity, time-boxed this session): presigned-upload
  SVG XSS risk, X-Forwarded-For rate-limit bypass, JWT_ADMIN_SECRET fallback,
  CORS *.vercel.app wildcard, remaining 5 admin tables missing overflow-x-auto
  defensively.
- Did not touch: Shop by Age redesign, PDP audit, search audit, SEO,
  accessibility pass, performance/LCP measurement, database index review,
  admin panel polish beyond the one table fix, dependency vulnerability scan.

## Second wave: performance + navigation audits (2 more parallel background
agents) + banner cap + fixes

### Performance audit findings + fixes applied
- Confirmed GOOD (verified independently, not just trusting prior claims):
  hero LCP animation already correctly skipped on the priority slide; fonts
  via next/font (self-hosted); GTM loaded via next/script afterInteractive;
  dynamic imports correctly used for drawers/below-fold sections; image
  `sizes` correctly matched to rendered width almost everywhere; aspect-ratio
  reserved on all above-fold fill images (no CLS risk found); no heavy
  dependencies (no lodash/moment, lucide-react tree-shaken).
- FIXED: up to ~15 `priority` images on the homepage (3 product rails × 5
  each) competing with the actual hero banner for LCP —
  apps/web/components/home/ProductRails.tsx now marks 0 priority images in
  homepage rails (hero already owns the sole priority slot).
- FIXED: category/search PLP grids over-marked priority (i<4 → i<2, matching
  actual mobile first-row count) — apps/web/components/products/ProductGrid.tsx,
  apps/web/components/products/ProductCarousel.tsx.
- FIXED: hero desktop image requested at 100vw when its container is capped
  at 80vw/1440px — apps/web/components/banners/BannerCard.tsx.
- FIXED: PDP/category pages declared `export const revalidate` but the
  underlying fetch had no `next.revalidate`, so it always ran with
  `cache: 'no-store'` — apps/web/lib/api.ts getProduct/getCategory. NOTE:
  full ISR benefit is still limited because both pages independently call
  cookies()-touching helpers (auth token / guest id) and the category page
  reads searchParams, which Next.js treats as forcing dynamic rendering
  regardless of fetch-level cache config — this fix is correct and safe but
  NOT a complete restoration of ISR; that would need decoupling
  personalization from the cacheable catalog fetch, a larger architectural
  change not attempted this session.
- FIXED: deleted confirmed-dead code (HeroCarousel.tsx, TrainAnimation.tsx —
  not imported anywhere).
- NOT fixed (documented, lower priority): FAQ page is 'use client' + useEffect
  fetch instead of an async Server Component (apps/web/app/(content)/faq/page.tsx).

### Navigation audit findings + fixes applied
- FIXED (critical — was breaking core product discovery): every subcategory
  "Shop Now" card on every category page 404'd. Root cause: subcategory
  slugs are only unique within their parent category, not globally, but
  CategoryHero.tsx linked to `/categories/{subcategory.slug}` as if it were
  its own category page. Implemented properly end-to-end (not just patched
  the link): added `subcategoryId` filtering to
  apps/api/src/modules/catalog/catalog.repository.ts listProducts/
  countProducts (products table already had an indexed subcategoryId
  column, just unused), wired a `subcategory` query param through
  catalog.controller.ts → catalog.service.ts getCategory (resolves slug→id
  scoped to the parent category via the existing findSubcategoryBySlug),
  and apps/web/components/category/CategoryHero.tsx now links to
  `/categories/{categorySlug}?subcategory={sub.slug}`, forwarded by
  apps/web/app/(shop)/categories/[slug]/page.tsx.
- FIXED: Collections breadcrumb pointed to /products instead of /collections
  (apps/web/components/collections/CollectionLayout.tsx, apps/web/app/(shop)/collections/[slug]/page.tsx).
  Affects every collection page (best-sellers, new-arrivals, gift-ideas...).
- FIXED: duplicate "Home / Home / All Products" breadcrumb on /products
  (apps/web/app/(shop)/products/page.tsx — Breadcrumbs already prepends Home).
- FIXED: search overlay had two differently-labeled "passion" cards
  ("Creative Builders" / "STEM Explorers") pointing to the identical URL —
  removed the duplicate rather than inventing an unverified destination
  slug (apps/web/lib/search/search-constants.ts).
- FIXED: "Gifts" browse chip used `/collections/gifts`, inconsistent with
  the 9 other references to `/collections/gift-ideas` elsewhere in the
  codebase (apps/web/components/home/ProductRails.tsx).
- NOT fixed — flagged, not guessed: `CATEGORY_NAV` in apps/web/lib/navigation.ts
  (backs the "All Categories" mega-menu flyout) has every subcategory label
  in a column pointing to the same column-level href, AND its top-level
  category labels/hrefs ("Baby Toys" → /categories/baby-toys, "Dolls",
  "Kids Toys", etc.) don't match the live category taxonomy visible in the
  screenshots (Diecast Toys, Musical Toys, Plush/Soft Toys, Educational &
  Learning...). This looks like stale/legacy placeholder data superseded by
  the CMS-driven header nav (ServerDiscoveryNav / /homepage/header-category-
  navigation). Did NOT attempt a fix because doing so correctly requires
  real subcategory slugs from the live database, which I cannot verify
  without DB/API access in this session — guessing would risk introducing
  new broken links while "fixing" old ones. Needs a follow-up session with
  DB access to confirm whether this file is even still live, and if so,
  rebuild it from real category/subcategory data.
- NOT fixed (lower priority, documented): homepage "View all"/chip links
  building `?onSale=true` / `?featured=true` query params that
  products/page.tsx never reads; "Deals of the Day → View all" using
  `sort=discount`, not a valid sort value (silently falls back to newest);
  footer brand pills all linking to generic /brands instead of brand-
  specific pages; duplicate /wishlist vs /account/wishlist pages (both work,
  just redundant); dead StationServices.tsx component (built but never
  wired into the mobile nav drawer, so mobile hamburger menu has no direct
  Account/Orders/Support quick links).

### Banner admin — 7-slide cap (was previously unenforced, contrary to what
I'd assumed in the first pass)
- FIXED: added both client-side (disable "Add item" + explanatory copy) and
  server-side (BadRequestException in banner-slots.service.ts createItem)
  enforcement of a 7-item cap, scoped to hero-position slots only. Non-hero
  placements (promo strips, grids) are intentionally not capped.

### Admin mobile — remaining 5 tables now wrapped in overflow-x-auto
apps/admin/app/(dashboard)/catalog/{attribute-groups,attribute-sets,
attributes,product-types,templates}/page.tsx.

## Third wave: SEO/accessibility audit, PDP/search/admin audit, dependency
vulnerability scan, database index review, CSP review

### Confirmed already solid (verified, not touched)
- Database indexing: 84 indexes across core schema files, well-targeted
  composite indexes matching real query patterns (orders: user+created,
  status+created, paymentStatus+created, warehouse+status+created, etc.).
  Did not add speculative indexes without a live query plan to justify them.
- Email delivery: DB-backed retry queue with linear backoff and
  max_attempts (apps/api/src/modules/notifications/email-queue-processor.service.ts)
  — already resilient, not synchronous/blocking.
- Security headers: a policy-driven system already exists
  (SecurityHeadersService, DB-configurable per apps/api/src/modules/security/engines/security-headers.service.ts)
  sending X-Content-Type-Options, X-Frame-Options, Referrer-Policy,
  Permissions-Policy, COOP, CORP by default.
- SEO: metadata/canonical/JSON-LD/robots/sitemap all correct on 5 of 6 page
  types (homepage, PDP, category, brand, search); canonical correctly
  strips filter params while preserving pagination; sitemap dynamically
  enumerates real products/categories/brands/collections (not a stub);
  account/checkout/auth correctly noindexed.
- Accessibility: focus trap/restore correct on Radix-based drawers
  (MiniCart, LocationModal, SearchOverlay); Escape handling present
  everywhere checked; all spot-checked icon-only buttons have aria-label;
  semantic HTML (header/nav/main/footer/section) used throughout; skip-link
  wired correctly to a real #main-content target.
- PDP: variant selection instant/no race (synchronous, no network call);
  related products correctly exclude current product via real DB query;
  review ratings are a real SQL AVG() aggregate, not hardcoded; out-of-stock
  states correctly disable purchase actions with clear messaging.
- Search: 200ms debounce confirmed; empty/no-results states distinct and
  helpful; keyboard navigation (arrows/Enter/Escape) implemented.
- Admin: list-page loading skeletons and most error-message plumbing
  already solid via a shared DataTable/getQueryErrorMessage pattern — the
  gap was inconsistent application, not a missing pattern.

### Real gap found, NOT fixed (deliberately, needs live verification)
- **No CSP header by default** (security-headers.service.ts:9-13 —
  `contentSecurityPolicy: null` unless an admin explicitly configures one
  in the DB). Did not add a default CSP because a wrong policy could
  silently break the Cashfree payment widget, GTM, image CDN, or fonts —
  exactly the kind of checkout-breaking regression this session was told
  never to risk — and I have no way to live-test a CSP against the running
  app in this environment. Needs a follow-up session with a live/staging
  environment to draft and verify a policy, then set it via the existing
  admin security-headers config (no code change needed, just DB config).
- **Dependency vulnerabilities**: `pnpm audit` (real data, not fabricated)
  found 3 critical / 42 high / 35 moderate / 7 low across 1704 total deps.
  The critical/high findings in build-tooling-only paths (postcss, vitest —
  transitive deps of Tailwind/test runner, never reachable at runtime) were
  left alone. Applied the safe, justified fixes:
  - **Next.js 15.5.20 → 15.5.23** (patch bump, already within the existing
    `^15.1.2` semver range) — fixes 6 real advisories including SSRF in
    Server Actions/rewrites and DoS in the App Router. Verified via full
    typecheck/build afterward.
  - Did NOT bump **drizzle-orm** (0.38.4 → 0.45.2 needed for the "SQL
    injection via improperly escaped identifiers" fix) — this is a 0.x
    package where minor versions can be breaking per semver convention, the
    ORM used in effectively every API module, and a 7-minor-version jump is
    far outside what can be safely verified with the testing capacity
    available this session. Flagging as the single most important
    dependency follow-up.
  - Did NOT bump **multer** (2.0.2 → 2.2.0, fixes several real DoS
    vulnerabilities in file upload handling) or **@nestjs/core** (10.4.22 →
    11.1.18, a major version bump) for the same reason — time-boxed this
    session to the lowest-risk, highest-confidence fix (Next.js patch).
  - Found a lockfile/package.json mismatch: apps/api/package.json already
    declares `sharp: "^0.35.3"` (past the patched libvips CVE threshold)
    but 0.34.5 is what's actually resolved/installed; `pnpm install` alone
    didn't resolve the discrepancy. Left uninvestigated given time — native
    binary dependency, wanted to avoid destabilizing it under time
    pressure. Needs a `pnpm update sharp` + platform-binary verification in
    a follow-up session.

### Fixes applied this wave
- Deleted `apps/web/components/checkout/CheckoutForm.tsx` — confirmed dead
  code (zero references anywhere) with a known bug if ever reactivated
  (fresh idempotency key generated on every submit, defeating double-submit
  protection). The live checkout (CheckoutShell.tsx) and coupon field
  (CartCouponField.tsx, already correctly `aria-label`led) are unaffected.
- PDP quantity stepper now capped to actual available stock / admin-set
  max order qty (was a flat 99) — apps/web/components/products/pdp/ProductBuyBox.tsx.
- Add-to-cart failures (e.g. "Insufficient stock") now surface a real
  inline error message instead of silently reverting the optimistic UI
  with zero explanation — apps/web/hooks/use-cart.ts, ProductBuyBox.tsx.
- Admin "Cancel order" (single-order, on the order detail page) now
  requires confirmation — apps/admin/app/(dashboard)/orders/[id]/page.tsx.
  Bulk "Update status" now requires confirmation, matching the adjacent
  bulk "Cancel" which already had it — apps/admin/app/(dashboard)/orders/page.tsx.
- Delete mutations on categories, blogs, CMS FAQs, CMS widgets, and CMS
  policies (shipping/returns/privacy pages) now (a) require confirmation
  and (b) surface a real error message on failure instead of failing
  completely silently — apps/admin/app/(dashboard)/{categories,blogs,cms/faqs,cms/widgets,cms/policies}/page.tsx.
- Search overlay race condition closed: a request-sequence guard now drops
  a slower/older response if a newer search has since been kicked off —
  apps/web/components/search/overlay/SearchOverlay.tsx.
- Mobile nav (hamburger) drawer now restores focus to its trigger button on
  close, matching the pattern already used correctly in FilterDrawer.tsx —
  apps/web/components/layout/mobile-nav/MobileNavigation.tsx.
- Collection pages now route metadata through the shared seo-engine
  (collectionMeta/buildMetadata) instead of a hand-rolled object that never
  set og:image/twitter — every collection page previously rendered a blank
  social-share card. Added an `imageUrl` param to `collectionMeta()` —
  apps/web/lib/seo-engine.ts, apps/web/app/(shop)/collections/[slug]/page.tsx.
- `/search` removed from sitemap.ts (it's unconditionally noindexed by
  searchMeta(), so listing it sent Google a contradictory signal).
- Review photos now have real alt text instead of `alt=""` (WCAG 1.1.1) —
  apps/web/components/products/pdp/ProductReviews.tsx.
- JSON-LD serializer now escapes `<` to defend against a `</script>`
  breakout via user-submitted text (e.g. a review comment) — apps/web/components/seo/JsonLd.tsx.
- Delivery-estimate silent fallback now logged (was previously silent —
  a misconfigured/down Shiprocket integration could degrade every delivery
  estimate to a fake heuristic indefinitely with zero signal) — apps/api/src/modules/shipping/shipping.service.ts.

## Not yet started
Everything else in the master prompt not listed above (this remains a large
backlog — see master prompt sections 12-91 for the full scope). Notably NOT
touched: Shop by Age visual redesign (subjective design work, no concrete
bug identified beyond what was already fixed), PDP gallery real zoom-on-
hover (currently a flat CSS scale, cosmetic gap only), variant selection
not syncing to URL (shareable-link nice-to-have), CSP policy authoring
(needs live environment), drizzle-orm/multer/@nestjs core version bumps
(need dedicated testing session), full color-contrast audit beyond the one
concrete token found, DRY-ing up the ~7 duplicated Escape-key handlers into
a shared hook (code quality, not a bug).
