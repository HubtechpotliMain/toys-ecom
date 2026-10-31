# UX and conversion audit (2026-10-30)

Evidence: live HTML and network checks, mobile measurements at 412 px (Chrome with Playwright), the built-in browser on desktop, and the product API for all 483 products. No checkout or payment step was exercised on production: that would create a real order. Checkout pricing was verified through the API test suite instead.

## Status after the 31 Oct releases

The owner approved fixing everything below ("fix everything, full freedom"). Live on production unless marked.

| # | Status |
|---|---|
| U1 | Fixed (c0c10b2f). Category pages are now also served from cache. |
| U2 | Fixed: slug trimmed by migration 0095; `/brands/khilona-junction` returns 200; the old path redirects (0096). |
| U3 | Fixed: "Genuine Product" only for brands marked official partner or products with a licence number. |
| U4 | Fixed: "Bestseller" = top 20 products with at least 3 units sold in the last 30 days (confirmed, shipped or delivered orders). |
| U5 | Category renamed **Fashion Dolls** with new copy; `/categories/barbie-dolls` → 308. The product titled "Magical Flying Barbie Doll" still needs renaming in the PIM (renaming it by SQL would bypass the publish lifecycle). |
| U6 | Open: needs an owned image uploaded in the CMS. |
| U7 | Fixed: compact one-line notice after 2.5 s (Settings / Essential only / Accept), below the cart and checkout bars; nothing non-essential loads before consent. |
| U8 | Fixed (c0c10b2f). |
| U9 | Fixed: the draft wording below is now the live Shipping Charges section. |
| U10 | Fixed: Privacy and Cancellation policies name Matosia Infotech. |
| U11 | Fixed: 13 answers from the live policies and checkout rules, server-rendered with FAQPage structured data. The old FAQ said free shipping started at ₹999. |
| U12 | Partly: rendered images already carry alt text (product name fallback); age data and short descriptions are still data entry. |
| U13 | No change needed: the PDP already pre-selects an in-stock variant when the default has no stock. |

Also fixed: the Return & Refund Policy's "[Insert Contact Number]" placeholder, and the support email (`care@khilonaJunction.in`, a domain with no mail server) → `care@khilonajunction.com`.

## What is working

- **No horizontal overflow** at 412 px on home, product, category and explore (`scrollWidth ≤ innerWidth`).
- **CLS 0.000** on all four templates.
- **Ratings appear only with real reviews.** `ProductRating.tsx` renders stars only when `reviewCount > 0`. The catalogue has 0 reviews, so no fake stars.
- **"BIS Certified" appears only when a BIS number is recorded** (`product-view.assembler.ts`, `autoTrust`). None are recorded, so the badge never shows. No invented certification.
- **Prices are honest.** Feed price, PDP price and JSON-LD price agree (selling price). MRP strikethrough comes from a stored MRP, and no item shows a discount of 70% or more.
- **Delivery and COD fees** come from one backend rule (`apps/api/src/modules/cart/shipping-rule.ts`). The six requested scenarios pass through the real `CartService.buildTotals`:

| Scenario | Delivery | COD fee | Total |
|---|---|---|---|
| ₹99 prepaid | ₹49 | ₹0 | ₹148 |
| ₹299 prepaid | ₹49 | ₹0 | ₹348 |
| ₹300 prepaid | ₹0 | ₹0 | ₹300 |
| ₹299 COD | ₹49 | ₹10 | ₹358 |
| ₹300 COD | ₹0 | ₹10 | ₹310 |
| ₹500 COD | ₹0 | ₹10 | ₹510 |

  Live `/settings/public` returns `free_shipping_threshold = 300`. The PDP shows "Free delivery on orders of ₹300 or more". Card "Free delivery" badges use the same threshold (`resolveDispatch` / `qualifiesForFreeDelivery`). The invoice prints the COD fee and reconciles (`test/checkout-charges.spec.ts`).

## Problems found

| # | Issue | Evidence | Impact | Recommendation | Owner decision? |
|---|---|---|---|---|---|
| U1 | **20% of product pages showed "Product Not Found" after a crawl burst** | 97 of 483; see technical audit | Lost sales and indexing | Fixed in code (deploy plus `STOREFRONT_RENDER_KEY`) | Deploy approval |
| U2 | **Brand page for 292 products 404s at the clean URL** | slug `"khilona-junction "`, page answers only at `/brands/khilona-junction%20` | Brand links and breadcrumbs broken; brand missing from sitemap | Code now trims slugs on update. In admin, re-save the brand slug as `khilona-junction`; the old URL is recorded for redirect | Admin action |
| U3 | **"Genuine Product" badge on all 483 products** | `autoTrust()` adds it unconditionally | Ambiguous on unbranded items; potentially misleading on 33 items named after licensed characters or marques with brand "Generic" or "Khilona Junction" | Show it only for verified-brand or licensed items | Yes |
| U4 | **"Bestseller" flag on 91 products, exactly the 91 "featured"** | product list API flags | If not sales-derived, it is a misleading badge | Derive from order data (e.g. top N by 30-day units) or remove | Yes |
| U5 | **Category named "Barbie Dolls" holds Generic fashion dolls**, plus a product titled "Magical Flying Barbie Doll" | category audit | Trademark and accuracy risk | Rename to "Fashion Dolls" with a 301 and slug history | Yes |
| U6 | Homepage category tile image hot-linked from `m.media-amazon.com` | homepage HTML | Third-party photo plus third-party dependency | Upload an owned image in CMS | Yes (content) |
| U7 | First-visit consent: none now, so analytics are effectively off | see analytics audit | No funnel data | Compact non-blocking bar (option B) | Yes |
| U8 | Skip link was removed | commit `7e8995fe` | Keyboard users lose WCAG 2.4.1 bypass | **Restored** (keyboard-only reveal) | — |
| U9 | Shipping Policy does not state ₹49 / ₹300 / ₹10 COD | live page says charges are "displayed during checkout" | Charges should be disclosed before checkout | Draft wording below | Yes (legal text) |
| U10 | Policy pages name the old entity | Privacy: "operated by Techpotli Ecom Private Limited". Cancellation contact: "TECHPOTLI E-COMMERCE PVT. LTD." | Identity inconsistency vs contact page, footer and invoices | Replace with Matosia Infotech wording | Yes (legal text) |
| U11 | FAQ page is 74 words | live crawl | Weak support content | Add delivery, COD fee, returns, age-guidance answers | No |
| U12 | 158 products lack age; 148 descriptions under 80 words; 1,978/1,982 images lack alt text | `product-seo-audit.csv` | Age filters and explore pages under-count; weaker accessibility | Fill from packaging, starting with the top categories | Data entry |
| U13 | 3 products default to a 0-stock placeholder variant | API | Usually fine (page shows Add to Cart), but the default variant carries no stock | Make an in-stock colour the default | Data entry |

### Draft Shipping Policy wording (for approval, not published)

> **Delivery charges.** Orders with a merchandise subtotal below ₹300 have a delivery charge of ₹49. Orders of ₹300 or more are delivered free. **Cash on Delivery** orders carry a handling fee of ₹10, which is not charged on prepaid orders. All charges are shown in your cart and at checkout before you pay.

## Not exercised

Live checkout, OTP, payment and order confirmation. Each would create a real order or a real SMS. To verify end to end, use a staging environment or approve one real low-value prepaid test order with an immediate refund.
