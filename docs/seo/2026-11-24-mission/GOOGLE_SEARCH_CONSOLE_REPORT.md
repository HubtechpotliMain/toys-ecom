# Google Search Console, GA4 and Business Profile Report

**Date:** 24 Nov 2026

## Status: not connected. No Search Console or GA4 data was read.

| System | What was tried | Result |
|---|---|---|
| Search Console (web) | Opened the performance report in the session's browser pane | Redirected to `accounts.google.com` sign-in. Not signed in, and this session does not enter account passwords |
| Search Console API | Searched the code for `googleapis`, `searchconsole`, `webmasters` | No integration exists |
| GA4 Data API | Searched the code for `analyticsdata` | No integration exists |
| GA4 on the site | Read the storefront code | Google Tag Manager `GTM-TBS6L6VM` loads only after cookie consent |
| Merchant Center | See MERCHANT_CENTER_REPORT.md | Feed is public and was audited; the account itself was not accessible |
| Business Profile | — | No physical store is known. Nothing was created or claimed |

Every figure about clicks, impressions, position, indexing status or revenue is therefore **absent from all reports**, not estimated.

## What can be said without Search Console (measured from outside)

| Check | Result |
|---|---|
| Site verification for Search Console | A verification change exists in the repository history (`chore: add Google Search Console verification`) |
| robots.txt | Reachable, lists the sitemap, blocks cart, checkout, account, search and sort/price facets. Does not block products or categories |
| Sitemap index | 200, 7 child sitemaps, all 200 |
| URLs offered for indexing | 749 products, 66 categories and subcategories, 10 brands, 4 collections, 19 explore pages, 21 blog posts, 17 static pages = **886** |
| Unknown URL | Returns HTTP 404 with `noindex` |
| Sort and filter URLs | Canonical points to the base listing |
| Paginated listing | `?page=2` has its own canonical and is crawlable |

## Exact steps to connect (owner, about 20 minutes)

### A. To let me read it in a session (quickest)

1. In the Claude desktop app's browser pane, open `https://search.google.com/search-console` and sign in with the Google account that owns the property.
2. Tell me it is done. I can then read Performance, Pages (indexing), Sitemaps and Core Web Vitals and replace every "unvalidated" label in KEYWORD_RESEARCH.md.

### B. For the automated weekly report (durable)

1. Google Cloud Console → create a project → enable **Google Search Console API** and **Google Analytics Data API**.
2. Create a **service account**; download its JSON key.
3. Search Console → Settings → Users and permissions → add the service account's email as a **Restricted** user.
4. GA4 → Admin → Property access management → add the same email as **Viewer**.
5. Store the key as a secret on the Railway **worker** service (suggested name `GOOGLE_SA_KEY_JSON`) and set `GSC_SITE_URL=sc-domain:khilonajunction.com` and `GA4_PROPERTY_ID=<id>`.
6. Tell me the variables are set. The weekly job design is in SEO_AUTOMATION_ARCHITECTURE.md §5. It is read-only.

Never paste the key into chat or commit it.

## First questions to answer once connected

| Question | Report | Why |
|---|---|---|
| How many of the 886 sitemap URLs are indexed? | Pages → "Why pages aren't indexed" | The Oct 30 incident left 97 product pages cached as "not found"; confirm they recovered |
| Which pages are "Crawled – currently not indexed"? | Pages | Usually thin or duplicate content: compare against the 221 short descriptions |
| Any "Soft 404" or "Duplicate without user-selected canonical"? | Pages | Validates the canonical and 404 handling |
| Queries with impressions and position 8 to 20 | Performance → Queries | Cheapest wins |
| Pages with high impressions and CTR under 1% | Performance → Pages | Title and description rewrites, with evidence |
| Do two URLs share one query? | Performance, filter by query | Settles STEM and building-blocks category vs explore |
| Mobile Core Web Vitals | Experience → Core Web Vitals | Real-user LCP, INP, CLS. Replaces lab guesses |
| Product snippets and Merchant listings | Enhancements | Counts valid, warning and invalid items; expect a `returnFees` warning to appear or clear after deploy |

## GA4 checks before trusting any number

1. Consent: GTM loads only after consent, so GA4 undercounts by the share of visitors who decline. Organic revenue from GA4 is a floor, not a total.
2. Events present in code: `view_item`, `search`, `add_to_cart`, `begin_checkout`, `add_payment_info`, `purchase`.
3. Events missing: `view_item_list`, `select_item`, `remove_from_cart`, `view_cart`, `add_shipping_info`, `add_to_wishlist`.
4. Compare GA4 `purchase` count for a week with paid orders in admin. A gap larger than the consent decline rate means a tracking fault.

## Google Business Profile

Applicable only if customers can visit or if you serve a defined local area. The registered address is an office in Kalkaji, New Delhi. Do not create a storefront listing for it unless customers are received there. An online-only business can exist on Google through Merchant Center and its website alone.
