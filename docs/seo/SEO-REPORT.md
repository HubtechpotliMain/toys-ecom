# Khilona Junction — SEO Report

**Date:** 26 Nov 2026 · **Branch:** `claude/seo-nov26` (cut from deployed `main` `3c2f3628`) · **Nothing in this branch is pushed or deployed.**

This report answers the 26 Nov brief. It builds on the work already live (Oct audit, 24 Nov missions 1 and 2) instead of repeating it. Detailed earlier reports: `docs/seo/2026-11-24-mission/`, `docs/seo/SEO_REMAINING_TASKS.md`.

## 0. Corrections to the brief

| The brief says | What is true | Why it matters |
|---|---|---|
| Brands: LEGO, Hot Wheels, Funskool, Mattel, Hasbro, Fisher-Price, Skillmatics | **None of these is stocked.** Live catalogue (768 products): Generic 382, Khilona Junction 294, Ekta 27, Manku 22, TNS 9, Centy 8, Alia 8, others under 5 | Brand pages, titles or "Hot Wheels set price in India" content for brands you do not sell would be misleading. Target them only once you stock them |
| Stack: PostgreSQL + Prisma, Next.js 15 | PostgreSQL + **Drizzle**; Next.js 15.5 storefront and admin on **Cloudflare Workers**; NestJS API and worker on **Railway** | Where fixes go |
| Run `/seo setup`, `/seo audit` … | The SEO plugin needs Python 3.10+, which is not installed on this PC (`/seo doctor`: "requires Python 3.10 or newer"). I did not install it. The baseline below uses the repo's own validator (`apps/web/scripts/seo-validate.mjs`) and direct probes of the live site | To use the plugin: install Python 3.12 from python.org, then run `/seo setup` |
| Search Console | Not connected (no service account set; the app's browser is not signed in) | No query, click or indexing data exists yet. Every keyword priority below is a judgement until it is connected |
| Age groups 0–12 months to 18+ | Ages are stored in months. 191 products have no age; at least 7 have an age that contradicts the product (§6) | Age pages and the `audience` field in Product markup depend on it |

## 1. Current score

**72 / 100** (judgement score using the plugin's weights; no field performance data, no Search Console data).

| Area (weight) | Score | Evidence (live, 26 Nov) |
|---|---|---|
| Technical (22%) | 88 | 16 sampled pages: 0 errors. Real 404 on unknown products and subcategories. Sort/filter URLs canonical to the base listing and blocked in robots.txt; `?page=2` self-canonical; search `noindex, follow`. Sitemap index with 7 children (17 pages, 66 categories, 10 brands, 4 collections, 19 explore, 23 posts, 768 products) |
| Content (23%) | 55 | 221 product descriptions under 300 characters (24 Nov count); 0 reviews; 382 products branded "Generic"; 0 GTIN/MPN; category pages have no FAQs authored |
| On-page (20%) | 80 | Unique titles, descriptions, canonical, OG on every template; one title over 65 characters (`/explore/occasion/birthday-gifts`, 69) |
| Structured data (10%) | 85 | OnlineStore, WebSite, Product/ProductGroup with Offer (INR, availability, strikethrough MRP, free shipping details, return policy), BreadcrumbList, CollectionPage with item list, BlogPosting. No rating emitted (correct: no reviews). Gaps: no GTIN, brand omitted for "Generic", wrong ages on some products |
| Performance (10%) | 60 | No field data (CrUX/Search Console not connected). Lab: product page HTML 238 KB; LCP image preloaded with `fetchpriority=high`; responsive `srcset` on gallery. The header logo also takes `fetchpriority=high`, and a second gallery image is preloaded |
| AI search readiness (10%) | 70 | Server-rendered HTML, clear H1s, FAQs on age pages, guides exist; thin product facts limit citation |
| Images (5%) | 60 | Main gallery images have descriptive alt; thumbnails are `alt=""` inside labelled buttons (correct). Stored alt text is empty on almost every gallery image; the alt-text batch is built but not run |

Repo validator, 16 pages (`node apps/web/scripts/seo-validate.mjs --base https://www.khilonajunction.com --urls …`): **0 errors, 3 warnings** (one long title, one ProductGroup page flagged "Product missing" by the validator, which does not know ProductGroup; one short description on the noindexed search page), 7 info (empty thumbnail alts, no GTIN, no brand on a Generic product).

## 2. Competitor patterns → what we adopt → where we can win

From a fresh structural sample on 26 Nov (`COMPETITOR-SAMPLE-2026-11-26.md`, with the URLs read) and the 18 Oct observations (`docs/seo-audit-2026-10/competitor-research.md`). Structure only; no competitor text or images were copied.

What the sample showed:
- **Our structured data is already ahead.** Amazon.in emits none. FirstCry's product data is in JavaScript only. Hamleys uses generic sitewide titles. Only Flipkart marks up return policy and shipping, and only Myntra marks up ratings.
- **The real gap is category-page content.** FirstCry, Flipkart and Myntra put a buying guide below the grid (FirstCry's includes an age-wise section and 10 FAQs). FirstCry's category description also shows live facts: item count and "prices from ₹N".

| What they do | Who | Pattern we adopt | Where we can beat them |
|---|---|---|---|
| One strong category page per product type, title "{Type} for Kids – Buy Online at Best Price in India" | FirstCry, Amazon.in, Flipkart, Hamleys | Already live: 15 categories, 57 subcategories, unique titles | Real intro + buying advice + FAQs on our category pages; theirs are mostly grids |
| Modifier landing pages (rechargeable RC car, big RC cars, return gifts) | FirstCry (`/mlpage/…`) | Subcategories and explore pages only where 3+ products qualify (the `MIN_INDEXABLE_PRODUCTS` gate) | No thin duplicates: one page per intent |
| Shop by age as a top-level axis | Hamleys, FirstCry | 7 age pages live with intro, FAQ and links to neighbouring ages | Correct ages on every product (theirs are often marketplace-seller data) |
| Price bands | Amazon, Flipkart filters; FirstCry pages | 3 budget pages live (under ₹299, ₹300–499, ₹500–999) | Gift-by-budget guides that name in-stock products with price |
| Indexed internal search pages | Amazon.in (`/s?k=`) | **Not adopted.** With 768 products these would be thin duplicates | — |
| Ratings everywhere | All | Only real, verified-buyer reviews. Fix #1 starts collecting them | Photo reviews from Indian parents; replies from the shop |
| Pincode delivery check, COD, returns near the button | FirstCry, Amazon, Flipkart | Live on the product page (pincode delivery check first on mobile, COD, returns, free shipping, sticky mobile buy bar) | Plain policy wording, no small print |
| Safety marks (BIS) stated on product pages | Hamleys, specialist stores | **Only when a certificate number is recorded per product.** None is recorded today | — |
| Parenting and gift content hub | FirstCry Parenting | 23 posts live; category pages link the matching guides | Dated, specific guides naming 5–8 in-stock products, refreshed each season |

## 3. Keywords a small store can win (unvalidated: no volume data)

Mapped to URLs that already exist. Do not create a new page for a query an existing page can answer.

| Intent | Example queries | Target URL | Products today |
|---|---|---|---|
| Age | educational toys for 3 year old; toys for 1 year old baby; gift for 5 year old boy | `/explore/age/3-5-years`, `/explore/age/1-3-years`, `/explore/age/5-8-years` | 177 on 3–5 |
| Age + occasion | birthday gift for 1 year old girl; 2 year birthday gift for boy | `/blog/2-year-birthday-gift-for-boy` (live); new age-wise guides (calendar §8) | — |
| Budget | remote control car under 1000; toys under 500; return gifts under 200 | `/blog/best-remote-control-cars-under-1000-for-kids`, `/explore/budget/*` | 140 RC |
| Modifier | rechargeable remote control car; rc stunt car; 1:24 diecast car; musical toys for babies | RC and diecast subcategories, `/categories/musical-toy` | 140 RC, 62 diecast, 75 musical |
| Hinglish | bachon ke khilone; remote wali car; baby ke liye khilona; gadi wala khilona; Krishna soft toy (Bal Gopal) | Same pages; use the phrase naturally once in the intro or a FAQ, never as a separate page | — |
| Seasonal | Christmas gifts for kids; return gifts for birthday party; Diwali gifts for kids; Children's Day gifts; Makar Sankranti / kite season outdoor toys | Blog guides, re-dated each year | 3 Diwali posts live |
| Cultural niche | Hindu god soft toys; Bal Gopal soft toy; Ram Lalla murti | `/blog/best-hindu-god-soft-toys-online-india` + product pages | few |
| Not now | toys; buy toys online; Hot Wheels; LEGO | Homepage only for generic terms; brands not stocked | — |

## 4. Top 10 fixes, ranked by impact vs effort

| # | Fix | Impact | Effort | Owner | Status |
|---|---|---|---|---|---|
| 1 | **Ask verified buyers for reviews after delivery** (email, 3 days after delivery) | High: conversion now; ratings in results later | Medium | Code | **Done on branch, off by default** (§5) |
| 2 | Connect Search Console (+ GA4) | High: every later decision needs it | 15 min | You | `docs/seo/GOOGLE_INTEGRATION_SETUP.md` |
| 3 | Run the Claude rewrite of the 221 thin descriptions (age, skills, material, size, in the box, batteries) | High | Low (pipeline built) | You approve | Promotional credit expires **3 Dec 2026**. 20-product sample first (~$5), then batch (~$17) |
| 4 | Correct the wrong ages (§6) and fill the 191 missing ages | High for age pages and Product markup | 2–3 h data entry | Staff | Admin → SEO → Product quality |
| 5 | Christmas gift guide by age and budget, live by 5 Dec | Medium-high, seasonal | 1 post | You approve | Brief in `CONTENT_STRATEGY.md` §4.1 |
| 6 | Real brand on the 382 "Generic" products; GTIN where the box has a barcode | Medium-high (Merchant listings, Product markup) | Data entry | Staff | — |
| 7 | Alt-text batch for ~3,400 gallery photos | Medium | Low (~$10) | You approve | Admin → AI Platform → Image alt text |
| 8 | Category buying guide below the grid (age-wise advice, what to check, 3–5 real FAQs) for the 5 largest categories; live "N toys from ₹X" in the description | Medium-high: this is the gap the competitor sample found | 1 day | Code + staff / Claude drafts | FAQs render already (admin SEO FAQs); the guide block and live facts are code |
| 9 | Header logo without `fetchpriority=high`; stop preloading the second gallery image | Low-medium (mobile LCP) | 30 min | Code | Measure with local Lighthouse before and after |
| 10 | Shorten `/explore/occasion/birthday-gifts` title (69 → ≤60) | Low | 5 min | Code | — |

Not recommended: adding `SearchAction` to the WebSite markup. Google retired the sitelinks search box in Nov 2024, so it no longer does anything in results. FAQPage markup is kept where it exists but not added for SERP benefit (Google retired FAQ rich results for all sites in May 2026); visible FAQs are still useful to shoppers.

## 5. What changed in this branch

| File | Why |
|---|---|
| `apps/api/src/modules/notifications/review-request.service.ts` (new) | Daily job on the marketing queue. Picks orders that are delivered or completed, placed by a signed-in customer, delivered 3–14 days ago and never asked. Claims each order first (conditional UPDATE on `orders.metadata.reviewRequestSentAt`, so no order is ever emailed twice and no migration is needed), leaves out products the buyer already reviewed, then sends one email through the normal dispatch path (respects the customer's email preference, also creates the in-app notification). At most 100 orders and 5 products per email per run. The email asks for an honest review, "good or bad", with no incentive, which keeps reviews eligible for Google's review guidelines |
| `apps/api/src/config/env.schema.ts`, `config.service.ts` | `REVIEW_REQUESTS_ENABLED` (off unless `true`), `REVIEW_REQUEST_DELAY_DAYS` (default 3) |
| `apps/api/src/modules/notifications/notifications.module.ts` | Registers the service |
| `apps/api/test/review-requests.spec.ts` (new) | Off means no query and no email; claim before send; already-claimed order skipped; fully reviewed order claimed without email; failed send counted; email escapes product names and contains no incentive wording |

Guests (orders without an account) are not asked, because writing a review requires signing in. WhatsApp is not used: no WhatsApp sender is wired up today.

**How to verify after you approve a deploy:**
1. Set `REVIEW_REQUESTS_ENABLED=true` on the Railway **worker** and API, redeploy.
2. Next day, worker logs show `Review requests: {"due":…,"sent":…}`; a test order you mark delivered 3 days ago receives the email; its link opens `/products/<slug>#reviews`.
3. In the database, that order's `metadata` has `reviewRequestSentAt`; running the job again does not send a second email.
4. When the first approved reviews exist, check a product page with `node apps/web/scripts/seo-validate.mjs --base https://www.khilonajunction.com --urls <product-url>` and Google's Rich Results Test: the Product should then carry `aggregateRating` (emitted automatically once `reviewCount > 0`).

### Fix #2: Christmas gift guide draft (category guides parked)

- `docs/seo/content/christmas-gifts-2026-draft.md` is post 1 of the content plan: **a draft for the CMS, not published**. It covers 15 in-stock products by age (1–12) and budget, with prices as of 26 Nov, meta title and description, and links to age, budget and category pages. All 28 links return 200. Licensed-character products were left out. Before publishing, check the prices and stock, paste it into admin → Blog, then add its slug to `GUIDES_BY_CATEGORY` in `apps/web/lib/seo/category-guides.ts` so category pages link it.
- Category buying guides: written and tested (5 categories, subcategory and age links, FAQs merged after admin FAQs), but **parked on branch `claude/seo-nov26-guides`**. The other session's branch `seo/full-overhaul` already adds guides to 8 category pages through the same component (page 1 of the clean URL only), so shipping both would duplicate the copy. Its set has no outdoor guide; the outdoor guide and the subcategory/age links from the parked branch can be ported into its `category-content.ts`.

## 6. Product data errors found today (fix in admin)

Ages are shown in months as stored. Check each against the box.

| Product | Stored age | Problem |
|---|---|---|
| Friction Turtle Toy for Toddlers | 216 months+ (18 years+) | Toddler toy marked adults-only; Product markup says `suggestedMinAge 18` |
| Musical Baby Walker with Multi-Function Activity Panel | 36–96 months (3–8 years) | Baby walkers are for babies |
| Panda Ride On Car (Toddler Steering Wheel Toy) | 36–60 months | Name says toddler |
| Kids Ride On Go Kart Car (Toddler) | 36–60 months | Name says toddler |
| Super Mini Slide (Baby Garden & Indoor Slide) | 60–144 months | Name says baby |
| UNO Card Game | 156–216 months (13–18 years) | Box is usually 7+ |
| Shinchan Moving Collectible Toy | 156–216 months | Likely a children's toy |

Also: 191 products with no age (invisible on age pages); 2 products with no brand at all.

## 7. What still needs you

1. Approve a deploy of this branch (or ask for changes). Then set `REVIEW_REQUESTS_ENABLED=true` when you want emails to start.
2. Search Console + GA4 (`docs/seo/GOOGLE_INTEGRATION_SETUP.md`).
3. Claude content run before 3 Dec; alt-text batch (`docs/seo/SEO_REMAINING_TASKS.md` A-3 to A-5).
4. Staff data entry: §6, ages, brands, GTINs.
5. Google Business Profile: only if customers can visit or collect at the Kalkaji address during staffed hours. An online-only business at a home or office address does not qualify; do not create one for a virtual office.
6. Return-shipping rule (free or customer pays) so the policy page and markup can state it.

## 8. 20-post content plan

Posts 1–12 are the dated calendar in `2026-11-24-mission/CONTENT_STRATEGY.md` §3 (briefs for the first six in §4). Each post names 5–8 in-stock products with price, links its category, and is re-dated when refreshed.

| # | Post | Keyword target | Links to |
|---|---|---|---|
| 1 | Christmas gifts for kids by age and budget | christmas gifts for kids | age pages, budget pages |
| 2 | Return gifts under ₹300 for birthday parties | return gifts for kids birthday | `/explore/occasion/return-gifts` |
| 3 | Indoor toys for winter holidays | indoor toys for kids | building, arts & crafts |
| 4 | Diecast scale guide: 1:24 vs 1:32 vs 1:64 | 1:24 scale diecast car | `/categories/diecast` |
| 5 | How to choose a remote control car by age | remote control car for kids | `/categories/remote-control-rc` |
| 6 | Gifts for a 3-year-old | educational toys for 3 year old | `/explore/age/3-5-years` |
| 7 | Kite season and outdoor toys | outdoor toys for kids | `/categories/outdoor-sports` |
| 8 | Gifts for a 5-year-old | gift for 5 year old boy / girl | `/explore/age/5-8-years` |
| 9 | Musical toys by age | musical toys for babies | `/categories/musical-toy` |
| 10 | Anime action figure starter guide | anime action figures india | `/categories/action-figure` |
| 11 | Holi gifts and outdoor play | holi gifts for kids | outdoor, pretend play |
| 12 | Gifts for a 1-year-old | birthday gift for 1 year old | `/explore/age/0-12-months`, `1-3-years` |
| 13 | Rechargeable vs battery RC cars | rechargeable remote control car | RC subcategories |
| 14 | Baby toys month by month (0–12 months) | toys for 0-12 months baby | `/categories/baby-toddler` |
| 15 | Pretend-play sets by age (kitchen, doctor, tools) | doctor set toy for kids | `/categories/role-pretend-play` |
| 16 | Gifts for 8–12 year olds | gifts for 10 year old boy | `/explore/age/8-12-years` |
| 17 | Toys under ₹500 that last | toys under 500 | `/explore/budget/300-499` |
| 18 | How to read a toy's age label (and why it matters) | toy age label | age pages, returns policy |
| 19 | Raksha Bandhan gifts for brothers and sisters | rakhi gifts for kids | seasonal (Aug) |
| 20 | Janmashtami: Bal Gopal toys and décor | bal gopal soft toy | soft toys, collectibles (Aug) |

The first three posts are not written in this branch (one fix at a time). Post 1 is the next content item because Christmas is four weeks away.

## 9. 90-day roadmap (weeks from 30 Nov 2026)

| Week | Tasks |
|---|---|
| 1 (30 Nov) | Connect Search Console + GA4. Claude sample (20 products), review, then batch before 3 Dec. Fix §6 ages. Deploy review requests and switch on. Publish Christmas guide |
| 2 (7 Dec) | Alt-text sample then batch. Ages for the 191 products (baby and toddler first). Return gifts post |
| 3 (14 Dec) | First GSC export: queries at positions 8–20, cannibalised pairs. Real brands for "Generic" products, top categories first. Diecast scale guide |
| 4 (21 Dec) | Category FAQs for the 5 largest categories. RC buying guide. Logo priority / second preload fix with Lighthouse before/after |
| 5 (28 Dec) | Review the first review-request results (sent, reviews written, approval rate). Refresh Christmas guide links as stock changes |
| 6 (4 Jan) | Gifts for a 3-year-old. Merchant Center: check item issues, add GTINs entered so far |
| 7 (11 Jan) | Kite season post. Re-title pages with high impressions and low CTR (GSC data, not guesses) |
| 8 (18 Jan) | Gifts for a 5-year-old (merge with the older educational post; 301 only with your approval) |
| 9 (25 Jan) | Musical toys by age. Category FAQs for the remaining categories |
| 10 (1 Feb) | Action figure guide. Decide Action Figures subcategories (110 products) |
| 11 (8 Feb) | Holi post. Outreach: 10 parenting bloggers / YouTube unboxers with a product to review honestly (no paid links, `rel="sponsored"` on anything paid) |
| 12 (15 Feb) | Gifts for a 1-year-old. Delhi directories (JustDial, IndiaMART only if accurate) |
| 13 (22 Feb) | Re-run the full audit; compare with this baseline; plan the next quarter |

**Weekly Search Console checks** (Performance, last 7 days vs previous 7, web search, India):
1. Non-brand clicks and impressions (filter out queries containing "khilona").
2. CTR and average position for category and age pages.
3. Queries at positions 8–20 (the cheapest wins).
4. Pages → Indexed vs not indexed, and the reasons (watch "Crawled – currently not indexed" on products).
5. Shopping → Product snippets and Merchant listings: valid vs invalid items.
6. Core Web Vitals (mobile): poor/needs-improvement URL groups.
7. Merchant Center: approved products and free-listing clicks. GA4: organic sessions → orders.

## 10. Off-site

- **Merchant Center free listings:** the feed is live at `/feed/google-merchant.xml` (768 items). Register it in Merchant Center if not done; GTINs and real brands are the main quality lever.
- **Legitimate link sources:** Indian parenting blogs and mom-blogger communities (product for an honest review, disclosed); YouTube unboxing channels for toys; local Delhi press for a story with real substance (for example a festive deity-soft-toy range); toy and parenting directories that list real shops; suppliers and brands you stock (Centy, Ekta) that list retailers. No paid links, PBNs or link exchanges.

## Before vs after

The re-run of the audit at the end of this round is in §1 (baseline). Fix #1 changes nothing visible to search until reviews exist, so a live re-run now would show the same score. The re-audit belongs after deploy plus the week-1 tasks.
