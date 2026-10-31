# Deployment checklist and record

Both rounds were approved by the owner ("push to production in both repo and merge with main") and pushed to `main` on `hubtechpotli/Toy-Junction` (Railway) and `HubtechpotliMain/toys-ecom` (Vercel).

## Release record

| Commit | Contents | Storefront (Vercel) | API (Railway) |
|---|---|---|---|
| `c0c10b2f` | Round 1: invoice seller guard, not-found rethrow, render key, explore 404, skip link, taxID, brand slug trim, 27 reports | live 01:33 UTC, 31 Oct | live 01:33 UTC |
| `8b7fce20` | Round 2: rupee font face, category ISR rewrite, no PDP/explore skeleton, content-visibility, consent notice, honest badges, Google categories, **migration 0095**, server-rendered FAQ | live | live 03:55 UTC; 0095 applied (verified through the API) |
| `e00d7877` | **Migration 0096** (`slug_history` + the two lost redirects), boot guarantee for `slug_history`, redirect resolver never 500s | no storefront change | live 06:27 UTC, after sitting "in_progress" on Railway for 2 h 20 m (Railway's status page showed "Degraded Performance"). Verified: resolver returns `data: null` for unknown paths; both redirects recorded; `/categories/barbie-dolls` → 308 `/categories/fashion-dolls` |
| `a6b8823c` | Catalogue taxonomy writes and every API boot revalidate the storefront's taxonomy cache tags | no storefront change | live 06:50 UTC. Did not purge the stale filtered Barbie page, which exposed the next defect |
| `5e95381d` | Revalidation posts to `WEB_APP_URL` (the variable the API config defines) instead of an unset `WEB_URL` → `localhost:3000`; boot logs the result | no storefront change | live with `4129484d` |
| `4129484d` | (Admin panel company details session) **Migration 0097**: `gstin` / `company_legal_name` settings rows → Matosia; one customer-care number +91 99114 75599 in settings, policies, FAQs and CMS pages | live 07:18 UTC (web and admin) | live 08:00 UTC after the owner's manual Redeploy (four deployments had been stuck "in_progress" for an hour). Verified: refund, cancellation and shipping policies and the FAQs show +91 99114 75599 and none of the three old numbers |

After the 08:00 boot, the filtered old category URL still served the pre-rename page, and the storefront's `/api/revalidate` answers 401 without the right secret. So the API's revalidation now reaches the storefront but is not accepted: `REVALIDATE_SECRET` is missing or differs between Railway and Vercel (owner action below).

## Owner action now

- [ ] Check the API's boot log on Railway for `Storefront revalidation on boot: N/4 tags accepted`. **If N is 0**, the storefront rejected the request: set one `REVALIDATE_SECRET` value on both the Railway API and Vercel web (Production) and confirm `WEB_APP_URL` on Railway is `https://www.khilonajunction.com`. Until revalidation works, admin edits to categories, brands, policies, pages, blogs, navigation and the announcement bar reach the storefront only when its caches expire (5 min to 1 h), and a renamed or deleted category can keep rendering on filtered URLs.
- [ ] Optional: set `STOREFRONT_RENDER_KEY` (one ≥32-character secret, same value on Railway API and Vercel web). Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Set the API first.

## Post-deploy verification (done 31 Oct unless marked)

- [x] `/v1/health` version = `8b7fce20`.
- [x] Unknown product, category and explore URLs → 404 for Googlebot and Chrome; valid ones → 200; `/category-isr/*` → 404.
- [x] `/categories/musical-toy` → `X-Nextjs-Prerender: 1`, `X-Vercel-Cache: HIT` (was MISS / no-store).
- [x] `/brands/khilona-junction` → 200 (slug trimmed by 0095).
- [x] Privacy and Cancellation policies: 0 TECHPOTLI mentions, Matosia Infotech present (version 2). Shipping Policy states ₹49 / ₹300 / ₹10 COD. Refund policy placeholder gone.
- [x] `/v1/faqs` → 13 unique FAQs, none mentioning ₹999. `/faq` renders 13 `<details>` with FAQPage JSON-LD.
- [x] `/v1/settings/public` → `support_email` and `store_email` = `care@khilonajunction.com` (visible after the 1-hour Redis cache expired).
- [x] Skip link hidden by default; `taxID` 07EPFPK1839K1ZL in the OnlineStore JSON-LD.
- [x] `/categories/barbie-dolls` → 308 to `/categories/fashion-dolls` (after `e00d7877`).
- [ ] `/categories/barbie-dolls?sort=price-asc` no longer renders the old page (needs storefront revalidation working; see owner action above).
- [ ] Next real order: invoice shows Matosia Infotech / 07EPFPK1839K1ZL and `seller_snapshot->>'version' = '2026-10-matosia-infotech'`.
- [ ] Re-run a 6-way concurrent sitemap crawl → 0 "Product Not Found" titles (not run: it would itself load the API from shared IPs; run it once `STOREFRONT_RENDER_KEY` is set).

## CI

The `CI` workflow's lint job has failed on every `main` commit since before this work: 17 `no-explicit-any` errors and 18 `no-console` warnings in seven API files this work did not touch (`main.ts`, `auth.helpers.ts`, `auth.repository.ts`, `cart.repository.ts`, `plm.service.ts`, `config.service.ts`, `init-observability.ts`). Railway deployed `c0c10b2f` and `8b7fce20` regardless. Fixing that lint debt is a separate task.

## Rollback

- Web: Vercel "Promote" the previous deployment.
- API: redeploy the previous commit on Railway. Migration 0095's content corrections stay applied (they are correct content). `database/drizzle/down/0095_down.sql` reverts the email setting and the category rename only; it deliberately does not restore the retired seller name in policies. Migration 0096 only creates a table and adds two redirect rows.
