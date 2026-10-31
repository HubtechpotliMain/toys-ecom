# 30-60-90 day growth roadmap (from 2026-10-31)

Baselines that exist today: 483 products, 483 in sitemap and feed, 0 reviews, 0 discoverable backlinks or brand mentions, and mobile lab LCP of 2.4–3.2 s. Baselines that do **not** exist yet: impressions, clicks, CTR, rankings, indexed URL count, organic revenue, CWV field data, AI citations. Days 1–30 are partly about creating them. No ranking position is promised.

## Days 1–30: make it correct and measurable

| Week | Work | Owner | Done when |
|---|---|---|---|
| 1 | Deploy this session's fixes; set `STOREFRONT_RENDER_KEY`; re-save the brand slug | owner + dev | post-deploy checklist green |
| 1 | Confirm the invoice check (SQL or PDF properties) for the invoice that showed TECHPOTLI | owner | classified as historical, or escalated |
| 1 | Approve and publish the policy wording (entity and delivery charges) | owner/legal | no TECHPOTLI on any live page |
| 1 | Consent decision (A, B or C) | owner | GA4 receives consented data, or the decision to run without it is recorded |
| 1–2 | Search Console and Bing Webmaster verification; submit the sitemap; export Links | owner | first performance and coverage data |
| 2–3 | Catalogue truth pass: brand field (manufacturer, private label or omit), licensing check on the 33 trademark-named items, rename "Barbie Dolls" | owner + catalogue | feed brand accurate; no unlicensed marque terms targeted |
| 2–4 | Data entry on the top 3 categories by count (action figures 92, RC 68, plush 45): age range, battery or size attributes, image alt text, manufacturer or importer | catalogue | those categories ≥90% complete in `product-seo-audit.csv` |
| 4 | Map `google_product_category` for all 15 categories | dev | 483/483 mapped |

KPIs to start tracking: indexed product URLs (Search Console), feed approvals (Merchant Center), consented GA4 sessions, and the share of the 483 products with complete data.

## Days 31–60: category depth and first useful content

- RC hub: a buying-advice block and FAQ on `/categories/remote-control-rc`, built from KJ's own RC specs (brief in `semantic-gap-analysis.md`).
- Diecast hub: a scale-to-size table.
- Publish the return-gifts guide (under ₹200/₹300) linking live SKUs and `/explore/occasion/return-gifts`.
- Collection `remote-control-rc-toys`: `noindex,follow` plus a link to the category (no URL change).
- Start post-delivery review requests (verified orders only).
- Supplier stockist outreach (digital PR phase 1); social profiles live and in `sameAs`.
- Performance: font audit, then re-measure with the same script.

KPIs: impressions and clicks on category pages; CTR on pages with ≥100 impressions; first reviews; stockist links.

## Days 61–90: scale what the data shows

- Use Search Console queries to pick the next two categories or age pages to enrich. Rewrite titles only where CTR is weak.
- Merge the two Diwali posts (after 8 Nov) with a 301.
- First-party data story for PR (only if the order data supports it).
- AI prompt panel: second monthly run, compared with month 1.
- Decide the canonical for STEM, building and outdoor overlaps using the ranking data.

KPIs: organic sessions to orders (needs consented GA4 or server-side attribution); organic revenue; ranking distribution for the mapped keywords; Merchant Center diagnostics trend; referring domains (relevant ones only).

## 90-day publishing plan (deliberately small)

| Week | Piece | Type |
|---|---|---|
| 5 | Return gifts under ₹200 / ₹300 (catalogue-backed) | commercial guide |
| 6 | RC car buying advice (category hub block plus FAQ) | category content |
| 8 | Diecast scale guide (hub block) | category content |
| 9 | Toys for 8–12 year olds: picks by interest (catalogue-backed) | age guide |
| 11 | Expanded `/faq` (delivery, COD, returns, age marks) | support content |
| 12 | One data story, if supported | PR asset |

Each piece needs a named author with real involvement, original photos where possible, and links to live SKUs. No auto-generated bulk pages.
