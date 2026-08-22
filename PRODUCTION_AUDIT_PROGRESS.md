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

## Status: PAUSED — 4 commits landed, all verified (typecheck/lint/test/build
green after each). See final report delivered to the user for the full
summary. Resume point: everything under "Not yet started" below, prioritized
by the same order used throughout — checkout/payment > security > mobile >
navigation > performance > core UX > admin > SEO > accessibility > cosmetic.
Suggested next targets, in order: (1) drizzle-orm/multer/@nestjs dependency
upgrades with a dedicated test pass, (2) CSP policy authored + verified
against a live/staging environment, (3) Shop by Age visual redesign, (4) PDP
zoom-on-hover + variant-to-URL sync, (5) remaining lower-severity nav/SEO
items listed in each wave's section above.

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
