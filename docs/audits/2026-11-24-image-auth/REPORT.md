# Admin sessions and image delivery: audit, changes and deployment (24 Nov 2026)

Branch `claude/image-auth-infra`, based on the deployed commit `9ff6d95d`.
Nothing in this branch has been deployed, pushed, or run against production.
Production was only read: public API responses, public image URLs, the live
admin login bundle and DNS.

## 1. Summary

| Area | State |
|---|---|
| Admin logout root causes | Five found, four confirmed in code, all fixed and tested |
| Upload authentication | Every upload and download now uses one authenticated transport |
| Session policy | 15 min token, 30 day idle, 90 day absolute, configurable, server-enforced |
| Product card images | Now served from the 320/640px files already stored for all 749 products |
| `images.khilonajunction.com` | **Not done.** Needs Cloudflare access this session did not have |
| Remaining image work | PDP gallery, banners, categories, blog, AVIF, presigned uploads: not started |

## 2. Confirmed root causes of admin logout

**A. Uploads are sent to a host the session cookie cannot reach (confirmed, live).**
The deployed admin bundle has `NEXT_PUBLIC_API_URL` inlined as
`https://toy-junction-production.up.railway.app/v1`
(`apps/admin/lib/api-base.ts` `getAdminMediaUploadBase`). The session cookie is
scoped to `.khilonajunction.com`, and `AdminAuthGuard` rejects any admin
request without it ("Admin session cookie required"). A browser on
`admin.khilonajunction.com` never sends that cookie to `*.railway.app`, so the
upload is answered 401. Evidence: the string in the live login chunks; the
guard at `apps/api/src/common/guards/admin-auth.guard.ts`; the code comment in
the old `mediaApi.upload` stating the cookie is `domain=.khilonajunction.com`.
Not verified by a signed-in upload (no credentials were used).

**B. A 401 from an upload signed the admin out without trying a refresh (confirmed).**
`uploadMediaWithProgress` (XHR) and `mediaApi.upload` (fetch) built their own
headers and had no refresh or retry. They run inside `useMutation`, and
`lib/query-client.ts` called `forceExpired` for any 401. A plus B means: click
upload, get signed out.

**C. Any failure to reach the refresh endpoint was treated as "session expired" (confirmed).**
`doRefreshAdminToken` returned `null` for a 401, a timeout, a 502 and a network
error alike, and `AuthHealthBoundary` called `forceExpired` on `null`. A laptop
waking before its network is up, a Wi-Fi blip, or the API restarting during a
deploy all showed the expired screen for a valid session.

**D. A lost refresh response ended the session a minute later (confirmed).**
Rotation retired the browser's cookie as soon as the server answered. If the
response never arrived, the browser kept a retired token; inside 60 seconds it
got an access token the guard then refused (the guard accepted only the
current hash), and after 60 seconds presenting it was treated as theft and the
session was revoked. Reproduced as a failing scenario and now covered by
`keeps the browser signed in when the refresh response is lost`.

**E. The CSRF cookie could strand a session (suspected, not observed).**
The refresh call itself required the `csrf_token` cookie, which is shared with
the storefront on the same parent domain. A browser without it could not
refresh, and refresh is what re-issues it.

Also found: `clearAdminCookies` omitted the cookie domain, so sign-out did not
remove the cookie from the browser (the server-side revoke still worked); the
audit-log "Export CSV" link could never authenticate (a plain link carries no
bearer token); the access token was persisted in `localStorage`.

Not a problem: staff already have individual accounts, mandatory TOTP, RBAC
enforced by `PermissionsGuard`, per-device sessions, invitations, step-up and
audit logging. No shared login exists and no accounts were created.

## 3. Authentication: before and after

| | Before | After |
|---|---|---|
| Access token | 15 min, in memory and `localStorage` | 15 min, memory only |
| Session lifetime | 180 days absolute, no idle limit | 90 days absolute, 30 days idle, env-configurable |
| Rotation | Old token retired when the server answers | Successor promoted when the browser first presents it |
| Reuse detection | Whole session revoked | Same, and detected on ordinary requests too; only that session |
| Refresh result | token or `null` | `ok` / `rejected` / `unavailable` |
| Sign-out trigger | any 401 anywhere | only a 401 from the refresh endpoint |
| Refresh timing | 3 min before expiry, per tab | 2 min before expiry, plus before every request and upload if under 90 s |
| Tabs | independent | Web Locks mutex and BroadcastChannel token sharing; sign-out propagates |
| Uploads/downloads | six hand-rolled fetch/XHR copies | one transport (`lib/api/transfer.ts`) |
| Upload host | bare Railway host | `api.khilonajunction.com`, falling back to the same-origin proxy |

The successor design is a deliberate deviation from "rotate on every refresh
and widen the grace window": it removes the lost-response failure at any
delay, without widening the 60-second window.

## 4. Images: what is actually there

Measured through the public API on 24 Nov (script in the session scratchpad,
read-only):

- 749 products; every one has a thumbnail; all on
  `pub-464047ea22fc4a1fa55c05f30301a867.r2.dev`.
- Originals: 709 WebP, 38 PNG, 1 AVIF, 1 JPEG. Average original 350 KB
  (40 sampled).
- All 749 have stored `small` (320px) and `medium` (640px) renditions,
  generated at upload by `media-processing.service.ts` (sharp). Average 21 KB
  and 60 KB. All 120 sampled URLs answered 200.
- Stored widths: 150, 320, 640, 1280, plus 1280 WebP and 1280 AVIF. The
  storefront used none of them.
- `Cache-Control: public, max-age=31536000, immutable` on recent objects; some
  older renditions carry no Cache-Control.
- `r2.dev` responses show no Cloudflare cache status. It is rate-limited and
  uncached, and not meant for production traffic.
- `/_next/image` is off since `66ddb641`, so there is no transformation-quota
  dependency today. The cost is that every card downloaded the original.
- `images.khilonajunction.com` does not resolve.

Changed: product cards (`BoardingPassProductCard`) load the stored renditions
through `srcset` and fall back medium, small, original, then the placeholder.
Expected card image transfer drops from about 350 KB to 21-60 KB each. This
is computed from the measured file sizes, not measured in a browser.

## 5. Files

New:
`apps/api/src/modules/admin-auth/admin-session.policy.ts`,
`apps/api/test/admin-auth-guard-session.spec.ts`,
`database/drizzle/0098_admin_session_pending_token.sql`,
`database/drizzle/down/0098_down.sql`,
`apps/admin/lib/api/api-error.ts`, `apps/admin/lib/api/transfer.ts`,
`apps/admin/lib/auth/access-token.ts`, `apps/admin/lib/auth/session-refresh.ts`,
`apps/admin/lib/auth/authorized-request.ts`,
`apps/admin/lib/auth/session-client.test.ts`,
`apps/admin/lib/api/upload-transport.test.ts`,
`apps/web/lib/card-image.ts`, `apps/web/components/products/card/CardImage.tsx`,
`apps/web/components/products/card/CardImage.test.tsx`.

Modified: API `constants.ts`, `decorators/index.ts`, `admin-auth.guard.ts`,
`csrf.guard.ts`, `admin-auth.controller.ts`, `admin-auth.repository.ts`,
`admin-auth.service.ts`, `admin-session.service.ts`, `auth-cookie.service.ts`,
two specs, the admin-auth README; database `schema/auth.ts`, `_journal.json`,
`run-migrate.cjs`; admin `api-client.ts`, `api-base.ts`, `auth-store.ts`,
`auth.ts`, `media-upload.ts`, `query-client.ts`, `session-manager.ts`,
`api/index.ts`, `api/courier.ts`, `AuthHealthBoundary.tsx`,
`audit-logs/page.tsx`; web `BoardingPassProductCard.tsx`.

## 6. Database migration

`0098_admin_session_pending_token`: adds nullable `next_token_hash`,
`next_issued_at` and one index to `admin_sessions`. Additive, idempotent
(`IF NOT EXISTS`), no data change, safe under the previous API build. The same
DDL is repeated in `run-migrate.cjs` because the production migration ledger
has skipped files before, and a missing column here would fail every admin
request. Not run against any database in this session; the SQL has not been
executed, only reviewed.

## 7. Tests run (all executed, 24 Nov)

| Suite | Result |
|---|---|
| API, full (`vitest run`) | 1,498 passed before the guard spec was added; guard spec 24 passed |
| Admin unit (`test:unit`) | 287 vitest + 18 node tests passed |
| Admin new: session client | 25 passed |
| Admin new: upload transport | 17 passed |
| Storefront, full | 390 passed (includes 11 new) |
| Typecheck api / admin / web | clean |
| ESLint on changed files | clean |

One existing admin test (`publish-flow`) timed out once while two suites ran
in parallel; it passed alone twice on this branch and on the base commit.

Mandatory scenarios and where each is covered:

| Scenario | Test |
|---|---|
| Access token expires | `renews an expired access token and completes the request` |
| Works for 3 hours | `survives three hours of refreshing every twelve minutes` (simulated rotations, not wall-clock) |
| Blog / banner / category upload after 20 min | `mediaApi.upload ... renews an expired token` (one shared code path) |
| Product image upload after expiry | `renews an expired token BEFORE sending the file` |
| Browser closed and reopened | `restores a session after a browser restart, from the cookie alone` |
| Multiple tabs | `gives sibling tabs an access token...`, `uses a token another tab obtained...` |
| Simultaneous calls | `coordinates one refresh for many simultaneous requests` (12 calls, 1 refresh) |
| One staff logs out | `leaves other staff signed in when one member signs out` |
| Revoked session | `denies access the moment a session is revoked` |
| Absolute expiry | `requires sign-in again after the absolute lifetime` |
| Invalid refresh token | `rejects a forged or unknown session cookie` |

Not tested: a real browser against a real API (no end-to-end run with
credentials), real multi-tab Web Locks behaviour, the migration on Postgres,
upload through the Cloudflare Worker proxy, any load or latency measurement.

## 8. Deployment

Order matters only slightly: the API and the admin app are compatible in both
directions (old admin with new API, new admin with old API).

1. Confirm a database backup exists (Railway Postgres backups).
2. Optional Railway variables (defaults apply if unset):
   `ADMIN_SESSION_ABSOLUTE_DAYS=90`, `ADMIN_SESSION_IDLE_DAYS=30`,
   `ADMIN_SESSION_ROTATION_GRACE_SECONDS=60`.
3. Merge to `main`. Railway redeploys the API and runs migration 0098 at boot.
   Cloudflare rebuilds admin and web.
4. Check `https://api.khilonajunction.com/v1/health` shows the new commit.
5. Sign in to admin, upload a product image, leave a tab idle 20 minutes,
   upload again.

Effects staff will notice: sessions older than 90 days, or unused for 30,
need one sign-in. Tabs open during the admin deploy keep working.

Optional and independent, and it fixes cause A on its own today: set the
admin build variable `NEXT_PUBLIC_API_URL=https://api.khilonajunction.com/v1`
in Cloudflare Workers Builds and rebuild. `API_URL` (the proxy upstream) can
stay as it is.

## 9. Rollback

- Code: revert the merge commit; Railway and Cloudflare redeploy.
- Database: leave the two columns in place (the old build ignores them). To
  remove them, run `database/drizzle/down/0098_down.sql` after the rollback.
- Sessions: a successor token issued but not yet used is lost on rollback;
  the browser's current token is untouched, so nobody is signed out.
- Images: revert `BoardingPassProductCard.tsx`; no data or object changed.

## 10. Still to do

1. **`images.khilonajunction.com`**: connect it as an R2 custom domain on
   `toy-ecom-media` (Cloudflare dashboard, R2, bucket, Settings, Custom
   Domains). Verify with a known object, check `cf-cache-status` goes MISS
   then HIT, add a cache rule if needed, then set `R2_PUBLIC_URL` and migrate
   stored URLs with a reversible host replace. Keep `r2.dev` enabled until
   every reference is moved. No object is deleted or rewritten.
2. PDP gallery, banners, category, blog and CMS images still load originals.
3. Renditions of WebP uploads are stored as JPEG; 320/640 WebP or AVIF
   renditions would be smaller. Needs a backfill job with a dry run.
4. Older renditions without Cache-Control need the header set (metadata copy).
5. Multipart uploads use `uploads/<timestamp>-<name>` keys with no random
   token; the presigned commit trusts a client-supplied `publicUrl`; magic-byte
   checks run only on the multipart path.
6. Presigned direct-to-R2 uploads, missing-object monitoring, and a CDN cache
   report are not built.
7. An end-to-end browser test of the admin session against a staging API.

## 11. Recurring cost

No new service. Cloudflare Workers Paid $5/month (existing). R2: storage
$0.015/GB-month and no egress fee; a custom domain adds no charge. No
Cloudflare Images plan is required by anything in this branch.
