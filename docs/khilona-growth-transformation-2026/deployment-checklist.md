# Deployment checklist (changes from this session)

**Nothing has been committed, pushed or deployed.** Production is unchanged. Each step below needs the owner's go-ahead.

## What ships

| Service | Change | Migration? | Config? |
|---|---|---|---|
| API (Railway) | New-invoice seller guard; storefront render-key throttle exemption (GET only, non-admin); brand slug trim on update; boot-time `seller_snapshot` DDL guarantee | **No new migration file.** `run-migrate.cjs` adds two idempotent `ADD COLUMN IF NOT EXISTS` statements (no-ops where 0094 already ran) | optional `STOREFRONT_RENDER_KEY` (≥32 chars). Inert if unset |
| Web (Vercel) | Product, brand and explore pages rethrow transient API errors; explore route moved out of `(listing)` (same URLs) with its own gate; skip link restored (keyboard-only); `taxID` in OnlineStore JSON-LD; render-key header on server-side GETs | — | optional `STOREFRONT_RENDER_KEY` (same value as the API). Server-only, not `NEXT_PUBLIC` |
| Admin | none | — | — |

## Pre-deploy

- [ ] Review the diff (`git diff`) and the new files listed in `implementation-log.md`.
- [ ] Database backup or snapshot on Railway (standard practice; this release has no data migration).
- [ ] Generate one secret, e.g. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`, and set `STOREFRONT_RENDER_KEY` to that value on **both** Railway (API service) and Vercel (web, Production). Set the API first: a key sent by the web but unknown to the API is simply not exempt, and nothing breaks.
- [ ] CI: the API lint job was red before this session (pre-existing `no-explicit-any` errors noted in project memory). Railway's "Wait for CI" may park the deploy at NEEDS_APPROVAL. Check `railway deployment list` or the dashboard. Do not use `railway up`.

## Deploy order

1. API (Railway, via push to `main`). Confirm `GET https://api.khilonajunction.com/v1/health` → `version` = the new commit, then `GET /v1/settings/public` → Matosia values.
2. Web (Vercel, same push). Confirm the deployment is Ready.

## Post-deploy verification

- [ ] `curl -s -o /dev/null -w "%{http_code}" https://www.khilonajunction.com/explore/occasion/not-real-x` → **404** (with and without a Googlebot UA).
- [ ] `/explore/occasion/birthday-gifts`, `/products/<any>`, `/categories/musical-toy` → 200 with real titles.
- [ ] Re-run the 6-way concurrent sitemap crawl (`collect.mjs` in the session scratchpad, or any crawler at similar concurrency) → **0** "Product Not Found" titles.
- [ ] Tab on any page shows "Skip to main content" top-left; a mouse click does not.
- [ ] Page source contains `"taxID":"07EPFPK1839K1ZL"` in the OnlineStore JSON-LD.
- [ ] In admin: edit brand "Khilona Junction" → slug `khilona-junction` → save. Then `/brands/khilona-junction` → 200, and `/brands/khilona-junction%20` → redirect.
- [ ] Place or receive the next real order. Its invoice shows Matosia Infotech / 07EPFPK1839K1ZL, and the `invoices` row has `seller_snapshot->>'version' = '2026-10-matosia-infotech'`.
- [ ] Sitemap products-0 = feed items = API total.

## Rollback

- Web: Vercel "Promote" the previous deployment. No data changes.
- API: redeploy the previous commit on Railway. The two DDL statements are harmless to keep. Unset `STOREFRONT_RENDER_KEY` to remove the throttle exemption without a deploy.

## Explicitly NOT in this release (needs separate approval)

Policy page wording (Privacy, Cancellation, Shipping); renaming the "Barbie Dolls" category; brand field changes in the catalogue or feed; the consent banner choice; the "Genuine Product" and "Bestseller" badge rules; any change to issued invoices; any production data migration.
