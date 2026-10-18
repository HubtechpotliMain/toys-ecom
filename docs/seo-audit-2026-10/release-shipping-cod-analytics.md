# Release: delivery & COD policy, consent-gated analytics, SEO fixes (2026-10-18)

- **Branch:** `feat/shipping-cod-analytics-seo`. Nothing is committed, pushed, deployed or migrated. Awaiting owner approval.
- **Full diff:** `release-2026-10-18.diff` in this folder (70 files: API, web, mobile, database, types).

## 1. Business-rule changes

### Calculation

All amounts are computed on the server in `apps/api/src/modules/cart/shipping-rule.ts`, the single policy file.

- **Merchandise subtotal** = Σ (selling price × quantity), GST-inclusive, **before** coupons. This preserves the existing rule that a coupon never costs a shopper free delivery.
- **Delivery** = ₹49 if the merchandise subtotal is below the threshold, otherwise ₹0.
  - The threshold is the admin setting `free_shipping_threshold`. Migration 0092 moves it from 200 to 300.
  - A blank or invalid setting falls back to ₹300. Before this change it fell back to ₹0, i.e. free delivery for everyone.
- **COD handling fee** = ₹10 when the payment method is COD, otherwise ₹0. It is never discounted.
- **Total** = items − coupon + delivery + gift wrap + COD fee. GST is unchanged and stays included in prices.

| Subtotal | Method | Delivery | COD | Total | Test |
|---:|---|---:|---:|---:|---|
| ₹99 | Prepaid | ₹49 | ₹0 | ₹148 | ✅ |
| ₹299 | Prepaid | ₹49 | ₹0 | ₹348 | ✅ |
| ₹300 | Prepaid | ₹0 | ₹0 | ₹300 | ✅ |
| ₹299 | COD | ₹49 | ₹10 | ₹358 | ✅ |
| ₹300 | COD | ₹0 | ₹10 | ₹310 | ✅ |
| ₹500 | COD | ₹0 | ₹10 | ₹510 | ✅ |

All six rows run through the real `CartService.buildTotals` in `apps/api/test/checkout-charges.spec.ts`.

### Where the fee is applied and snapshotted

- **Snapshot:** the new column `orders.cod_fee` records the fee actually charged. It is included in `orders.total_amount`. Historical orders keep 0.
- **Rebinding:** the method can change between attempts (prepaid → close gateway → COD, or the reverse). One conditional UPDATE (`OrdersRepository.applyPaymentMethodCharges`) swaps the stored fee inside the total, and only on unpaid orders. It runs:
  - at order creation, including idempotent reuse of a pending order;
  - at COD confirmation;
  - at the Cashfree session.
- **Prepaid protection:** the Cashfree session strips any COD fee *only* from an order bound to prepaid, and charges and records that repriced total. An order concurrently bound to COD is refused, not stripped.
- **Failed COD confirmation:** the order is returned to prepaid, so an online retry still works.
- **Downstream:**
  - Shiprocket receives the fee as `transaction_charges`.
  - The invoice prints a "COD handling fee" line, and its grand total still reconciles.
  - Refunds are capped at the stored total, which for prepaid equals the amount captured.

### Customer-facing changes

| Where | Change |
|---|---|
| Cart, mini-cart, checkout summary | "Delivery" line (₹49 or FREE); "COD handling fee" line when COD is priced; "Add ₹X more for free delivery" |
| Checkout payment step | COD option labelled "+₹10 additional charge"; moving to review re-prices for the chosen method |
| Order confirmation, account order detail | Delivery and COD fee lines; a COD order reads "Total to pay on delivery" |
| Product page offers | "Free delivery on orders of ₹300 or more" (was "above", which was wrong at exactly ₹300) |
| Product cards | "Ships Tomorrow" removed (no dispatch data backs it), now "In stock". "Free delivery" appears only when that product alone meets the threshold read from settings. If the threshold can't be read, no claim is shown |
| Mobile app (next build) | Validate sends the payment method; a COD fee line and label in checkout |

## 2. SEO fixes in this branch

- **Product sitemap:** the live sitemap had 0 URLs. The fixed build shows 360 of 360 API products, all unique.
- **Merchant feed:** the live feed had 0 items.
  - Every item carries a price, availability and `identifier_exists`.
  - Any fetch failure, or the 5,000-product cap, now throws instead of publishing a partial feed.
  - Expect a lag of up to roughly 1–2 hours behind new products. The feed revalidates hourly, and Next's data cache persists across builds; this was confirmed locally.
- **Validator:** `seo-validate` now fails on an empty child sitemap or feed.
- **Policy stub pages:** the duplicate `/pages/{privacy,refund,shipping-policy,terms}` pages are excluded from the sitemap and served `noindex, follow`.
- **Homepage social image:** `og:image` and `twitter:image` restored.
- **Search relevance:** production runs on the Postgres fallback, since Meilisearch is disabled.
  - Before: results were sorted newest-first, so 0 of the top 12 for "car" were cars.
  - Now: whole-word name match > name match > keyword-only match. Replayed on live data, 3 of the top 5 are cars, and "doll", "teddy", "puzzle" and "remote control" are unchanged.
  - The Meilisearch path now preserves hit order and the admin's pin/boost rules.
- **Analytics item IDs:** item IDs are now product slugs, the same as the Merchant feed `g:id`.

## 3. Analytics and consent

**Before (from `analytics-audit.md`):**
- GTM, and with it GA4 `G-9W6Z5DL4L6`, Ads `AW-18442380369`, Clarity and the Meta Pixel `1369075972066142`, loaded on every page **before** any consent.
- The pixel ran inside GTM on three triggers.
- There were no GA4 e-commerce events.
- Purchase fired for unconfirmed orders and used the browser cart.

**Now:**
- `lib/analytics/consent-bootstrap.ts` runs first in `<head>`:
  - Consent Mode v2 defaults are all denied.
  - **GTM loads only after analytics or marketing consent. Meta's script loads only after marketing consent.** This is "basic" Consent Mode: nothing at all is sent before a choice.
  - A pre-installed `fbq` stub neutralises GTM's own pixel tag. Its snippet exits because `fbq` already exists, and its `init`, `consent` and `track*` calls are dropped. Meta's real `fbevents.js` decorates our stub rather than replacing it; this was checked in its source.
- The choice persists for 12 months, then the banner asks again.
- A footer "Cookie settings" link reopens the banner. Withdrawing clears the `_ga`, `_gcl`, `_fbp` and `_clck` cookies and reloads.
- There are no `<noscript>` trackers.
- **Events** (`lib/analytics/events.ts`, GA4 schema in the dataLayer plus Meta standard events):

| GA4 | Meta | Where |
|---|---|---|
| page_view (GTM/GA4) | PageView | first load (bootstrap) and client-side navigations |
| view_item | ViewContent | product page |
| search | Search | search results |
| add_to_cart | AddToCart | after the server accepts the line |
| begin_checkout | InitiateCheckout | checkout (Buy Now uses the previewed item) |
| add_payment_info (`payment_type`) | AddPaymentInfo | payment → review |
| purchase | Purchase | success page, **server-confirmed orders only** (captured prepaid, or confirmed COD) |

- **Purchase details:**
  - `transaction_id` and Meta `eventID` are both the order number. Purchase fires once per browser, and the platforms dedupe across devices.
  - **Value convention:** value = what the customer pays (items after coupon + delivery + COD fee). `shipping`, `cod_fee` and `tax` are sent as separate fields, and `payment_type` is `cod` or `online`.
  - No personal data is sent. No server tokens exist, so no Conversions API yet.
- COD Purchase is reported at confirmation, not at cash collection. Use `payment_type=cod` to exclude return-to-origin (RTO) parcels in reporting.

## 4. Tests executed (actual results)

| Suite | Result |
|---|---|
| API `vitest` (960) | **946 passed**, 12 skipped, **2 failed: `auth-transport.spec.ts`, pre-existing**. They fail identically on the base code with these changes stashed. |
| New/updated API tests | `checkout-charges.spec.ts` (20), `payment-flow.spec.ts` (14, incl. prepaid-never-pays-COD and the COD-race refusal), `checkout-attempt.spec.ts` (₹299/₹300), `search-relevance.spec.ts` (5) |
| Web `vitest` | **233 / 233** (30 files), incl. `consent-analytics.test.ts` (21: runs the shipped bootstrap), `catalog-pagination.test.ts` (7), `dispatch.test.ts` (7), `CartSummary.test.tsx` (7) |
| Mobile `jest` | **96 / 96** |
| Database journal ordering | 3 passed (2 DB-backed checks skipped: no `TEST_DATABASE_URL`) |
| Type-check | API, web, mobile, types and database: clean |
| Lint (changed files) | clean |
| Production builds | `nest build` ✅; `next build` against the live API ✅ |
| Browser (local production build, live API) | first visit makes **0 requests** to Google, Meta or Clarity; consent default denied; banner and Cookie settings present; no hydration errors; cards ≥ threshold show "Free delivery", ₹99 does not; no "Ships Tomorrow" |

**Not tested:**
- Real Cashfree payments and real COD orders. No orders were created and no money moved.
- Real GA4 and Meta delivery after consent. Not run, to avoid sending live events.
- The DB-backed integration tests (CI only).

## 5. Integrations status

| Integration | Status | Action needed |
|---|---|---|
| GTM `GTM-TBS6L6VM` | Existing ID preserved; now consent-gated | **Owner, in GTM:** pause or delete the Custom HTML Meta Pixel tag (the code now neutralises it, but removing it is clean). Add Custom Event triggers and GA4 Event tags (send ecommerce data) for the events above. Add the Ads conversion on `purchase`. Publish. |
| GA4 `G-9W6Z5DL4L6` | Inside GTM only | Mark `purchase` a key event; check Enhanced Measurement history-change page views |
| Meta Pixel `1369075972066142` | Existing ID preserved; owned by code | Verify in Events Manager → Test Events after deploy: one PageView per navigation, Purchase deduped by order number. A Conversions API needs a server token (`META_CAPI_ACCESS_TOKEN`), which isn't present. |
| Search Console | A verification meta tag is present; no API access here | Resubmit `/sitemap.xml` after deploy |
| Merchant Center | No access here | Fetch the feed after deploy; review diagnostics |
| Cashfree / Shiprocket | Code paths updated; no live calls made | Verify on the first real COD shipment that the courier's collectable equals the order total (`transaction_charges` is a documented field; collectable behaviour unconfirmed) |

## 6. Production deployment checklist (requires approval)

1. Approve, then commit and push the branch, and merge to `main`.
2. **API (Railway) deploys first.**
   - The boot step `run-migrate.cjs` applies migration 0092: it adds `orders.cod_fee` and moves the threshold 200 → 300. `ensureCriticalSchema` also guarantees the column.
   - Check the logs for "Critical schema ensure complete".
   - Run `select key, value from settings where key='free_shipping_threshold'` and expect `300`.
   - Delete the Redis key `settings:public` (or save any setting in admin). The product page "Free delivery on orders of ₹X" reads that cached snapshot.
3. **Web (Vercel)** after the API is healthy.
4. **Smoke test production:**
   - Cart at ₹299 shows ₹49 delivery and "Add ₹1 more".
   - At ₹300, delivery shows FREE.
   - At checkout, choosing COD shows a ₹10 line and choosing prepaid removes it.
   - Place one real low-value prepaid order and one COD order.
   - Check the Cashfree amount, the order total, the invoice and the Shiprocket COD collectable.
5. **Feeds:**
   - `curl …/sitemaps/products-0.xml | grep -c '<url>'` should be about 360.
   - The feed's `<item>` count should match within a couple of hours.
   - Run `pnpm --filter @repo/web seo:validate:prod -- --strict`.
6. **Consent:**
   - In a private window, make sure no GTM or Facebook requests happen before you choose.
   - "Accept all", then check GTM and the pixel in Tag Assistant / Pixel Helper.
   - "Cookie settings" → "Essential only" should reload with nothing loaded.
7. **GTM and Meta changes** from section 5.
8. **Mobile:** ship the app update. Older builds show a COD total ₹10 lower than what is charged at confirmation.

## 7. Rollback

- **Code:** revert the merge commit and redeploy the API and web. All behaviour changes are in code.
- **Database:**
  - `orders.cod_fee` is additive. The old code ignores it, so it's safe to leave.
  - To restore the old threshold: `update settings set value='200' where key='free_shipping_threshold'`, then delete the Redis `settings:public` key.
- **Consent:** reverting restores the previous always-on GTM. Note that this re-opens the pre-consent tracking gap.

## 8. Open decisions and known limitations

- **COD fee on returns:** should it be refunded? Today, the refund cap includes it for COD orders.
- **GST on delivery and COD fees:** an accountant should decide. The invoice keeps both outside taxable value, as shipping was before.
- **"Car & Desk" bobbleheads** still rank above cars for "car". Fixing that needs type- or category-aware ranking, or re-enabling Meilisearch.
- **Earlier open items still need decisions:**
  - the Bestseller badge on every featured product;
  - cannibalising page pairs;
  - unpublishing the four CMS policy stubs;
  - the soft-404 / loading boundary.
