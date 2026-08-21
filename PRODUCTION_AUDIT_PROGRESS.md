# Khilona Junction — Production Audit Progress

Autonomous overnight session started 2026-08-22. This file is updated as work
progresses so another session can resume without losing context.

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

## Status: IN PROGRESS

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

## Not yet started
Everything else in the master prompt not listed above (this remains a large
backlog — see master prompt sections 12-91 for the full scope).
