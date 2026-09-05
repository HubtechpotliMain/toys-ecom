# Mobile — Real-Device Test Checklist

Nothing in this list has been executed yet: no Android or iOS build of this codebase has run on a device or simulator in the development environment (no Java/Android SDK, no macOS, no EAS login). Run it on **one Android phone and one iPhone** against the **staging** API with Cashfree **sandbox** before the first store submission. Record the build number, OS version and date next to each section.

## 0. Build under test

| | Android | iPhone |
|---|---|---|
| Build (`APP_BUILD_NUMBER`) | | |
| OS version | | |
| API base URL shown under Account → footer | | |
| Cashfree environment (Account → footer shows `staging`) | | |

## 1. Launch

- [ ] Cold start shows the splash, then Home within 3 s on Wi-Fi
- [ ] Airplane mode cold start: offline banner, cached Home still renders, no crash
- [ ] Forced-update screen does NOT appear (API `MOBILE_MIN_SUPPORTED_BUILD` ≤ build)
- [ ] Rotate/lock/unlock: no layout break (portrait only)

## 2. Authentication

- [ ] OTP sign-in: code arrives, wrong code shows "That code is wrong or has expired", correct code signs in
- [ ] Resend cooldown counts down from 30 s
- [ ] Password sign-in and "Forgot password" email arrive; reset link opens the website
- [ ] Register: validation messages inline; duplicate email → "already exists"
- [ ] Google sign-in (after B4 client ids): account created/linked, no browser tab left open
- [ ] Sign in with Apple (iPhone, after B4): first sign-in passes the name, second sign-in works without it
- [ ] Kill the app, reopen after 20 min: still signed in (silent refresh), cart intact
- [ ] Security → sign out another device: that device is signed out on its next request
- [ ] Sign out: cart empties, wishlist empties, Home still works as guest

## 3. Browsing

- [ ] Home: banners auto-rotate, tap opens the right listing, "See all" links work
- [ ] Categories tab → category → subcategory chips → products
- [ ] Filters sheet: age, price, discount, brand, in-stock; result count updates; "Clear all"
- [ ] Sort sheet: price low→high reorders visibly
- [ ] Infinite scroll loads more; "You've seen everything" at the end; pull-to-refresh
- [ ] Brand and collection pages open; share sheet contains the website URL

## 4. Search

- [ ] Type 2 letters → suggestions; tap a product suggestion → PDP
- [ ] Type fast ("bl", "blo", "bloc", "blocks"): results match the final text, never an earlier query
- [ ] Empty result copy; clear button; recent searches persist after restart; trending chips

## 5. Product page

- [ ] Gallery swipes, counter updates, thumbnails jump; images sharp, no layout jump while loading
- [ ] Variant chips change price/stock; sold-out variant disabled state readable
- [ ] Quantity respects max; Add to cart shows toast with "View cart"; badge on Cart tab increments
- [ ] Buy now → checkout with only that item
- [ ] Heart on PDP and on a card in a grid: saved in place, wishlist count updates
- [ ] Recommendation rails render (no crash) and open products
- [ ] Reviews list paginates; Write a review requires sign-in; submitted review → toast

## 6. Cart and coupons

- [ ] Quantity + / − updates totals from the server; trash icon at quantity 1 removes
- [ ] Save for later / Move to cart
- [ ] Invalid coupon → error toast; valid coupon → savings line; remove coupon
- [ ] Out-of-stock item blocks Checkout with the red hint

## 7. Checkout (signed in)

- [ ] Saved addresses listed, default preselected; Add new → PIN code autofills city/state
- [ ] Estimated delivery days shown; totals (items, discount, delivery, GST, total) match the website for the same cart
- [ ] Gift wrap toggle re-prices; message saved on the order
- [ ] COD (when enabled): "Place order" → success screen → order shows "Cash on delivery"

## 8. Checkout (guest)

- [ ] Delivery details form requires email; "Change" reopens prefilled
- [ ] Pay → success → "Track this order" opens Track an order prefilled and finds the order
- [ ] Guest email receives the confirmation

## 9. Payment — Cashfree sandbox (P0)

- [ ] Pay → Cashfree sheet opens in **sandbox** (test UPI id `success@upi` or sandbox card) → "Payment successful" with order number
- [ ] Order appears in My Orders as Paid; website shows the same
- [ ] Decline (sandbox `failure@upi`): "Payment failed", "Try again" reopens the sheet for the **same** order number
- [ ] Close the sheet without paying: "Payment not completed", no email, "Pay now" works, "Change payment method" shows the locked order summary
- [ ] Tap Pay 5× quickly: exactly one order in My Orders
- [ ] Airplane mode right after paying (before the sheet closes): "Confirming your payment"; reconnect → order becomes Paid (webhook or verify)
- [ ] Kill the app while the UPI app is open, pay there, reopen: checkout shows the saved order and turns to success after one check
- [ ] Kill the app while the sheet is open, do not pay, reopen: "Complete payment" screen, Pay works
- [ ] Complete payment from My Orders on a pending order
- [ ] Try to pay an already-paid order (deep link to old checkout state): "Already paid"
- [ ] Background the app during the sheet for 2 min, return: sheet still usable or verify runs

## 10. Orders

- [ ] List filters (All/Active/Delivered/Cancelled); pagination; pull-to-refresh
- [ ] Detail: progress bar, items open PDP, invoice shares a PDF, Buy again fills the cart
- [ ] Cancel (when allowed) asks for confirmation; status updates
- [ ] Return request on a delivered order submits
- [ ] Guest tracking with wrong email → error; correct → status card

## 11. Push notifications (after B1 + B5)

- [ ] First successful order offers "Turn on notifications"; accept → token registered (API `device_tokens` row)
- [ ] Place order on the website for the same account → phone receives "Order confirmed"
- [ ] Tap notification while app is closed → opens that order (after sign-in if needed)
- [ ] Tap while app is open → navigates without duplicate screens
- [ ] Settings → Offers toggle off → no promo pushes; system-level denied → "Open settings"
- [ ] Sign out → `device_tokens.revoked_at` set; no further pushes on that phone

## 12. Deep links (after B2 + B3 association files are live)

- [ ] `https://www.khilonajunction.com/products/<slug>` from WhatsApp opens the PDP in the app (Android: no disambiguation dialog)
- [ ] `/categories/<slug>`, `/collections/<slug>`, `/pages/faq` open natively
- [ ] `/account/orders/<id>` while signed out → login modal → lands on the order
- [ ] `/checkout/...` and `/auth/...` open the **browser**, not the app
- [ ] `khilonajunction://products/<slug>` custom scheme works
- [ ] Cold start from a link shows the Home button in the header (no dead end)

## 13. Offline and resilience

- [ ] Airplane mode: browsing cached pages works, banner shown, Add to cart shows the offline toast immediately (not a spinner)
- [ ] Reconnect: banner disappears, queries refetch
- [ ] Slow network (throttle to 3G): skeletons, no double requests in the API logs
- [ ] API 500 (point to a broken staging route): "Something went wrong on our side" + Try again, no raw text

## 14. Background / resume

- [ ] Background 30 min → resume: session refreshed silently; cart badge correct
- [ ] Low-memory kill → reopen: lands on Home, checkout draft preserved (≤ 6 h)

## 15. Accessibility

- [ ] TalkBack / VoiceOver: PDP → cart → checkout → pay fully navigable; prices read as "₹1,499, was ₹1,999, 25 percent off"
- [ ] Payment status changes are announced (live region)
- [ ] Font scale 130 %: no clipped buttons; 44 dp targets
- [ ] Contrast: badge and muted text readable in sunlight

## 16. Sign-out and privacy

- [ ] After sign-out, restart the app: no order history, no address, no checkout draft visible
- [ ] Guest: after a successful order, the checkout draft (address/email) is cleared
- [ ] Android: app is not in the device backup (Settings → Backup shows no data for it)

## 17. Store-review dry run

- [ ] Reviewer account (password login) can complete a sandbox purchase
- [ ] Account deletion path visible under Account → Profile
- [ ] Privacy policy and terms open from Account → Policies
