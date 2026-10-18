# Analytics / Tracking Audit — Khilona Junction (2026-10-18)

Scope: GTM, GA4, Google Ads, Meta Pixel, Clarity, consent. Read-only; no events sent.
Evidence: repo at branch `feat/shipping-cod-analytics-seo` (dirty tree), live `https://www.khilonajunction.com/` HTML, and live container `https://www.googletagmanager.com/gtm.js?id=GTM-TBS6L6VM` (container **version 11**), both fetched 2026-10-18.

Labels: **FACT** = read in code or a live response. **HYPOTHESIS** = inferred, still to be checked in Tag Assistant or Meta Pixel Helper.

---

## 0. Executive summary

| # | Severity | Finding |
|---|---|---|
| A1 | P0 (legal) | **FACT**: Consent is not enforced. GTM loads on every page before any choice is made. It fires GA4, Google Ads, Clarity and Meta Pixel. "Essential only" only writes localStorage and POSTs to the API. No tag reads it. No Consent Mode defaults or updates exist anywhere. |
| A2 | P1 | **FACT**: The GTM container itself carries the Meta Pixel (Custom HTML tag, `fbq('init','1369075972066142'); fbq('track','PageView')`). It is attached to **3 triggers**: `gtm.init_consent`, `gtm.init` and `gtm.js`. **HYPOTHESIS**: so it runs init plus PageView up to 3 times per hard load. That matches the "Duplicate Pixel ID" warning noted in `lib/meta-pixel.ts:63-69`. |
| A3 | P1 | **FACT**: Meta PageView fires only on hard loads. The container has no History Change trigger, so client-side (SPA) navigations send no Meta PageView. The code comment at `lib/meta-pixel.ts:139-140` says GTM handles SPA PageViews. It does not. |
| A4 | P1 | **FACT**: There are **zero dataLayer e-commerce events**. The codebase pushes nothing to `dataLayer`, and the container has only the gtm.init/js/init_consent triggers. GA4 (G-9W6Z5DL4L6) and Google Ads (AW-18442380369) get page_view only. There is no `purchase` event and no Google Ads conversion. |
| A5 | P1 | **FACT**: Meta `Purchase` is client-only and is keyed only on `?order=` in the URL. For Buy Now orders, the value and ids come from the **persisted cart, not the item bought**. COD and prepaid are not told apart, and the event carries no payment-status check of its own. |
| A6 | P2 | **FACT**: There is no server-side Conversions API (CAPI), no GA4 Measurement Protocol, and no Meta or Google access token anywhere. No secret is exposed client-side. |
| A7 | P2 | **FACT**: Microsoft Clarity (project `yfhd3rfoq4`) is loaded via a GTM template. It is not disclosed in the code and is not gated by consent. |

---

## 1. GTM

| Item | Evidence |
|---|---|
| Container ID source | **FACT**: `apps/web/app/layout.tsx:89`: `const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID ?? 'GTM-TBS6L6VM';` (env var with a hard-coded fallback). |
| Loader | **FACT**: `layout.tsx:106-117`: `<Script id="gtm" strategy="afterInteractive">` with the standard snippet. `<noscript>` iframe at `layout.tsx:118-125`. |
| Other GTM/gtag code | **FACT**: The grep across `apps/web` for `googletagmanager\|GTM-\|dataLayer\|gtag` finds only `layout.tsx` (lines 89, 113-115, 120) and a comment at `lib/meta-pixel.ts:12`. There is no direct `gtag.js` and no `G-` id in the code. |
| Live HTML | **FACT**: `GTM-TBS6L6VM` appears 3 times: the static `<noscript>` iframe, plus 2 inside the RSC flight payload (the inline loader and the noscript). `googletagmanager.com/gtm.js` appears once (the loader is injected client-side by next/script). No `gtag/js?id=G-` tag is in the HTML. **There is one container and no duplicate GTM.** |
| Container v11 tags (FACT, from the `resource.tags` / `rules` of the live gtm.js) | See the table below. |

| Tag | Type | Fires on |
|---|---|---|
| 0 | Google tag `G-9W6Z5DL4L6` (GA4) | `gtm.init` |
| 1 | Custom template `__cvt_MQDKZ` = **Microsoft Clarity**, projectId `yfhd3rfoq4` (permissions: inject `https://www.clarity.ms/*`) | `gtm.js` |
| 2 | Google tag `AW-18442380369` (Google Ads) | `gtm.init` |
| 3 | Conversion Linker (`__gclidw`, url_passthrough on) | `gtm.js` |
| 4 | **Custom HTML: Meta Pixel 1369075972066142** (init + PageView) | `gtm.init`, `gtm.js` **and** `gtm.init_consent` (`once_per_event`, not once per page) |

- **FACT**: The container has no consent settings on any tag, no Consent Mode template, no custom-event triggers and no History Change trigger. The `setDefaultConsentState` and `ads_data_redaction` strings in gtm.js are part of the generic runtime, not configuration.
- **HYPOTHESIS**: GA4 SPA page_views depend on the "page changes based on browser history events" setting in GA4 Enhanced Measurement (GA4 UI, not checked).

## 2. Meta Pixel

| Item | Evidence |
|---|---|
| Pixel ID source | **FACT**: `lib/meta-pixel.ts:23`: `process.env.NEXT_PUBLIC_META_PIXEL_ID ?? '1369075972066142'`. The live HTML has `facebook.com/tr?id=1369075972066142` (noscript img from `components/analytics/MetaPixel.tsx:17-27`). The same ID is hard-coded in GTM tag 4. |
| Loader | **FACT**: The code never calls `fbq('init')` (`meta-pixel.ts:57-80`). GTM tag 4 is the sole loader. `withFbq` polls every 100 ms for up to 20 s until `getState().pixels` contains the ID, then flushes a queue (`meta-pixel.ts:94-134`). `MetaPixel` is mounted at `layout.tsx:128-130` and calls `ensureFbq()`. |
| PageView | GTM tag 4 only (hard loads; see A2/A3). `fbqPageView` (`meta-pixel.ts:158`) has **no callers**. |
| ViewContent | `components/analytics/MetaViewContent.tsx:18-20`, rendered at `app/(shop)/products/[slug]/page.tsx:174`. Params `content_ids:[product.id]`, name, `content_type:'product'`, category, `value: sellingPrice`, INR (`meta-pixel.ts:162-171`). |
| Search | **Not implemented.** |
| AddToCart | `hooks/use-cart.ts:96-105` (on mutation success, after the server accepted the line). `content_ids:[product.id]`, `contents[{id,quantity,item_price}]`, `value = price*qty` (`meta-pixel.ts:173-182`). |
| InitiateCheckout | `components/checkout/CheckoutShell.tsx:68-73`, once per mount when `cart.items.length>0`. Value = `cart.totals.grandTotal ?? subtotal` (`meta-pixel.ts:191-213`). **FACT**: For Buy Now, `cart` is the unrelated persisted cart (see the comment at `CheckoutShell.tsx:~107-113`). The event then either does not fire (empty cart) or reports the wrong items. |
| AddPaymentInfo | **Not implemented.** |
| Purchase | `components/checkout/CheckoutSuccessClient.tsx:23-43` calls `fbqPurchaseOnce(orderNumber, snapshot)` (`meta-pixel.ts:239-266`). See below. |

**Purchase details**
- **FACT**: The snapshot is saved at `CheckoutShell.tsx:363`, *before* `completeCheckout()`, into sessionStorage `kj_fbq_pending_order_v1` (`meta-pixel.ts:219-236`). On `/checkout/success?order=N`, path 1 uses that snapshot. Path 2 (signed-in users) uses `order.totalAmount` and items (with **slug/SKU as content_ids**, so ids do not match ViewContent/AddToCart, which use product UUIDs).
- **FACT, dedupe**: localStorage `kj_fbq_purchased_v1` holds the last 50 order numbers, and `eventID = purchase-<orderNumber>` (`meta-pixel.ts:247-261`). This protects against a refresh or revisit **in the same browser**. A second device or cleared storage will fire again. The marker is written even when the pixel never loads (event dropped after 20 s), so that purchase is lost for good.
- **FACT, payment gating is indirect**: every client route to `/success` checks `paymentStatus==='captured'` first (`CheckoutShell.tsx:366-389`, `CheckoutCallbackClient.tsx:52-54`, `CheckoutFailureClient.tsx:41,76`, `account/OrderDetailActions.tsx:60`). The success page itself does no check. Opening `/checkout/success?order=<own pending order>` while signed in fires Purchase from order detail (path 2), and so does a stale tab whose snapshot is still in sessionStorage.
- **FACT**: COD orders fire Purchase at placement (before cash is collected), with the same event and no `payment_method` param. Value = GST-inclusive item total minus coupon, plus shipping and gift wrap (`apps/api/src/modules/cart/cart.service.ts:233-249`, `packages/utils/src/gst.ts:12-20,57-90`).
- **FACT, Buy Now**: Purchase value/ids come from the persisted cart (`CheckoutShell.tsx:363`). If the cart is empty, nothing is saved, so guests get no Purchase at all and signed-in users get the path-2 fallback.

**CAPI / tokens**
- **FACT**: The grep of `apps/api/src` for `graph.facebook|META_ACCESS|capi|conversions api` finds nothing relevant. The only Facebook code is OAuth login (`config.service.ts:437-440`: `OAUTH_FACEBOOK_CLIENT_ID/SECRET`, server-side). No `NEXT_PUBLIC_*` token is exposed. The only public IDs are the GTM ID and the Pixel ID, and both are public by design.
- **FACT**: `apps/api/.../plm/intelligence/product-analytics.service.ts:61-70` `recordPurchaseForOrder(orderId)` is an **internal PLM counter**: one `repo.recordPurchase(productId, unitRevenue)` per unit, fire-and-forget. It is called from `checkout.service.ts:595` (prepaid confirmed) and `:744` (COD). It sends nothing to Google or Meta. It is the natural server hook for future CAPI and GA4 Measurement Protocol calls.

## 3. dataLayer e-commerce (GA4 schema)

**FACT**: None of view_item, view_item_list, search, add_to_cart, begin_checkout, add_payment_info, purchase or refund exist. No `dataLayer.push` exists outside the GTM bootstrap (`layout.tsx:111-115`). The container has no triggers to consume them either. Refunds exist only as internal PLM counters (`product-analytics.service.ts:80-82`).

## 4. Consent

| Item | Evidence |
|---|---|
| Banner | **FACT**: `components/security/CookieConsentBanner.tsx:49-125`, mounted at `layout.tsx:134`. Buttons: "Essential only" `persist(false,false)` (:100), "Analytics" `(true,false)` (:108), "Accept all" `(true,true)` (:116). |
| Storage | **FACT**: localStorage `kj_cookie_consent_v1` = `{essential, analytics, marketing, decidedAt}` (:5, :57-64). It never expires (no TTL or version re-prompt). It is persisted across visits on the same device. |
| Server record | **FACT**: Three POSTs to `${NEXT_PUBLIC_API_URL}/security/compliance/consent` (:25-44, :69-72) to `security.controller.ts:96-104`, which stores userId and IP. |
| Effect on tags | **FACT**: none. Nothing reads `kj_cookie_consent_v1` (the grep finds only the banner). GTM (`layout.tsx:106`) and therefore GA4, Ads, Clarity and Meta load `afterInteractive` on first visit, before the banner is answered. No `gtag('consent','default'/'update')` exists anywhere, in code or container. |
| Withdrawal | **FACT**: There is no "Cookie settings" re-open control. The banner only shows when storage is empty (:53-55). `/cookies` (`app/(content)/cookies/page.tsx:45`) mentions "on-site consent" controls that do not exist. |
| Non-essential (should be gated) | Analytics: GA4 G-9W6Z5DL4L6 (`_ga`, `_ga_*`), Microsoft Clarity (`_clck`, `_clsk`, `CLID`). Marketing: Google Ads AW-18442380369 plus Conversion Linker (`_gcl_*`, url passthrough), Meta Pixel (`_fbp`, `_fbc`). Essential: `guest_id` (set by the server on HTML, 1 yr), cart/auth, `kj_cookie_consent_v1`. **FACT**: The meta-pixel localStorage/sessionStorage markers are tracking-adjacent but local only. |

## 5. Env / config inventory (names only)

| Name | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_GTM_ID` | `apps/web/app/layout.tsx:89` | fallback `GTM-TBS6L6VM` |
| `NEXT_PUBLIC_META_PIXEL_ID` | `apps/web/lib/meta-pixel.ts:23` | fallback `1369075972066142` |
| `GOOGLE_SITE_VERIFICATION` | `apps/web/app/layout.tsx:61-62` | fallback token hard-coded. Live meta `google-site-verification` is present (Search Console). |
| `NEXT_PUBLIC_API_URL` | `CookieConsentBanner.tsx:6` | consent POST target |
| `OAUTH_FACEBOOK_CLIENT_ID/SECRET` | `apps/api/src/config/config.service.ts:437-440` | login only, not ads |
| (none) | GA4 / Google Ads / Clarity IDs | exist **only inside the GTM container**, not in the repo |
| (none) | Merchant Center | the feed at `app/feed/google-merchant.xml/route.ts` uses no Merchant-specific env var (grep) |

- `apps/web/next.config.ts` and `apps/web/vercel.json` contain no analytics config and no CSP. `vercel.json` sets only region, install and build.
- **LIMITATION**: Reading `apps/web/.env*` (including `.env.local.example`) is blocked by a permission deny rule, so env-example names could not be cross-checked.

---

## 6. Recommended implementation

### 6.1 One consent-aware loader: `apps/web/components/analytics/ConsentScripts.tsx` (replaces `layout.tsx:106-125` and `:128-130`)
1. Add an inline script with `strategy="beforeInteractive"` (or a raw `<script>` in `<head>`) **before** GTM:
   ```js
   window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}
   gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',
     analytics_storage:'denied',functionality_storage:'granted',security_storage:'granted',wait_for_update:500});
   gtag('set','ads_data_redaction',true); gtag('set','url_passthrough',true);
   // returning visitor: read kj_cookie_consent_v1 synchronously and gtag('consent','update',…)
   ```
2. Keep loading GTM `afterInteractive`. Google tags then run in Consent Mode v2 (cookieless pings while denied).
3. Add `lib/consent.ts` with a `getConsent()`/`setConsent()`/`onConsentChange()` store backed by `kj_cookie_consent_v1`, plus a version and a 12-month expiry. `CookieConsentBanner.persist` (`CookieConsentBanner.tsx:57-75`) calls `setConsent`, which runs `gtag('consent','update', {analytics_storage, ad_storage, ad_user_data, ad_personalization})`, pushes `dataLayer.push({event:'consent_update', ...})`, and runs `fbq('consent', marketing?'grant':'revoke')`.
4. Add a footer "Cookie settings" link that re-opens the banner (withdrawal). On revoke, send a consent update with denied values and `fbq('consent','revoke')`.

### 6.2 Meta Pixel: move it out of GTM and into code (owner plus code)
- **Owner, GTM UI**: **pause or delete tag 4 (Custom HTML Meta Pixel)** in GTM-TBS6L6VM and publish. This removes the 3-trigger duplicate (A2) and the race documented in `meta-pixel.ts:11-20`.
- **Code**: `lib/meta-pixel.ts` becomes the sole loader. Run `fbq('consent','revoke')` **before** `fbq('init', META_PIXEL_ID)`, and inject `fbevents.js` only once `marketing===true` (prefer not loading the script at all until consent). Fire PageView on first load and on route change (`usePathname` + `useSearchParams` effect in `MetaPixel.tsx`). This fixes A3. Delete the polling path (`meta-pixel.ts:53-134`).
- **Alternative** (if the owner prefers GTM ownership): keep tag 4 but set its trigger to *Initialization only* (`once per page`), add the consent check "Require additional consent: ad_storage", add a History Change trigger for PageView, and have the code push dataLayer events that GTM maps to fbq. **Do not do both.**
- Clarity (tag 1): owner adds a consent check (analytics_storage) in GTM, or uses the Clarity consent API.

### 6.3 One event module: `apps/web/lib/analytics/events.ts`
Each helper pushes the GA4 `ecommerce` object to dataLayer (after `dataLayer.push({ecommerce:null})`) **and** calls the Meta equivalent (gated by consent). Use one item-id convention everywhere: **product UUID** (or the SKU, which must match the Merchant feed `g:id`; check `app/feed/google-merchant.xml/route.ts`).

| Helper | GA4 event | Meta | Call site (change) |
|---|---|---|---|
| `trackViewItem` | view_item | ViewContent | `MetaViewContent.tsx:18` (rename to `ProductViewTracker`) |
| `trackViewItemList` | view_item_list | — | PLP/category grids (new) |
| `trackSearch` | search | Search | search results page (new) |
| `trackAddToCart` | add_to_cart | AddToCart | `hooks/use-cart.ts:99` |
| `trackBeginCheckout` | begin_checkout | InitiateCheckout | `CheckoutShell.tsx:70-73`. Use `buyNowPreview` data when `buyNowVariantId` is set. |
| `trackAddPaymentInfo` | add_payment_info (`payment_type: cod/online`) | AddPaymentInfo | `CheckoutShell.tsx` payment to review step (~:353-355) |
| `trackPurchase` | purchase | Purchase | `CheckoutSuccessClient.tsx:23-43` |
| (server) refund | refund via Measurement Protocol | — | API refund flow (later) |

GTM (owner): add a Custom Event trigger for each of the event names above. Add the GA4 Event tag with "Send ecommerce data: dataLayer". Add the **Google Ads Conversion** tag on `purchase` (value, currency, transaction_id) and enable Enhanced Conversions if desired.

### 6.4 Purchase correctness and dedupe
- `transaction_id` = **orderNumber**, and Meta `eventID` = **orderNumber** (drop the `purchase-` prefix, or keep it but use the identical string in CAPI later).
- Gate the event on the server truth: the success page fires only after order detail returns with `paymentStatus==='captured'` **or** `paymentMethod==='cod' && status confirmed`. Guests need a guest-safe order-summary endpoint, or have `checkout.verifyPayment`/the COD response carry the totals. Pass the totals in the store instead of the pre-placement cart snapshot (`CheckoutShell.tsx:363`), which fixes the Buy Now value.
- Value convention (document and keep): `value` = grandTotal (GST-inclusive, after coupon) **including shipping**. Send `tax` and `shipping` as separate GA4 fields. Send `payment_type` (`cod`/`online`). Consider sending COD Purchase with a custom param so a later RTO can be excluded.
- Client dedupe: keep the localStorage list (`kj_fbq_purchased_v1`, renamed `kj_purchase_tracked_v1`), but write the marker **only after** the event was actually handed to dataLayer/fbq.
- Future server side: in `checkout.service.ts:595` / `:744`, beside `recordPurchaseForOrder`, enqueue Meta CAPI `Purchase` (same `event_id` = orderNumber, hashed email/phone, `fbp`/`fbc` captured at checkout) and the GA4 MP `purchase` (same `transaction_id`). Only do this when stored consent is `marketing`/`analytics`. That needs new server-only env vars, e.g. `META_CAPI_ACCESS_TOKEN`, `GA4_API_SECRET` (never `NEXT_PUBLIC_`).

### 6.5 Owner actions (outside code)
1. GTM: pause or delete the Meta Pixel Custom HTML tag (or rescope it as in 6.2), add consent checks to Clarity, add GA4 event and Ads conversion tags plus custom-event triggers, then publish.
2. GA4: confirm Enhanced Measurement history-change page views, mark `purchase` as a key event, and link Google Ads and Merchant Center.
3. Meta Events Manager: after deploy, verify a single PageView per navigation and Purchase dedupe (Test Events), and turn off "Automatic advanced matching" if consent policy requires it.
4. Update `/cookies` policy text to name GA4, Google Ads, Meta and Clarity.
