# 90-day roadmap (weeks from Mon 30 Nov 2026)

Builds on the 26 Nov plan (`docs/seo/SEO-REPORT.md` §9 on branch `claude/seo-nov26`) and the content calendar in `docs/seo/2026-11-24-mission/CONTENT_STRATEGY.md`. Every guide names 5–8 in-stock products with price, links its category and age page, and is re-dated when refreshed.

| Week | Content | Pages & code | Off-site & reviews | Monitoring |
|---|---|---|---|---|
| 1 (30 Nov) | Christmas gifts for kids by age and budget | Deploy this branch. Admin: footer brands, CTA, 7 wrong ages | Search Console + Bing + Merchant Center set up (MANUAL-TODO 2–4) | Validator re-run on 21 URLs; Rich Results Test on a product, category, blog post |
| 2 (7 Dec) | Best toys for 2 year olds in India | Buying guides + FAQs for the other 7 categories (STEM, building, fashion dolls, outdoor, arts & crafts, collectibles, toys & games) | Deploy review requests; switch on | Merchant Center diagnostics |
| 3 (14 Dec) | Return gifts under ₹300 | Live "N toys from ₹X" line in category intros (code) | Contact 5 parenting bloggers | First GSC data: queries at positions 8–20 |
| 4 (21 Dec) | Diecast scale guide (1:24 vs 1:32 vs 1:64) | ₹1000–1999 and ₹2000+ budget pages (admin) if approved | 5 YouTube unboxing channels | Core Web Vitals report (mobile) |
| 5 (28 Dec) | Refresh Christmas guide for New Year gifts | Ages for the 191 products without one (baby/toddler first) | Review first review-request results | Pages indexed vs not indexed |
| 6 (4 Jan) | Gifts for a 3-year-old | Real brands on "Generic" products (top categories first) | Supplier retailer listings (Centy, Ekta) | Merchant listings: approved vs disapproved |
| 7 (11 Jan) | Kite season and outdoor toys (Makar Sankranti) | Re-title pages with high impressions and low CTR (GSC data only) | Local Delhi press pitch | CTR by template |
| 8 (18 Jan) | Gifts for a 5-year-old | GTINs entered so far added to the feed check | — | Cannibalisation check: `/explore/interest/stem` vs `/categories/stem-toys` |
| 9 (25 Jan) | Musical toys by age | Category FAQs edited in admin from real customer questions | 5 more bloggers | — |
| 10 (1 Feb) | Anime action figure starter guide | Action Figures subcategories (owner decision) | — | Positions for category primaries |
| 11 (8 Feb) | Holi gifts and outdoor play | Toy Safety page, once BIS facts exist | Review drive: reminder for orders delivered in Dec–Jan | — |
| 12 (15 Feb) | Gifts for a 1-year-old | All gallery images in the product sitemap (needs an API endpoint) | Directories (JustDial) | — |
| 13 (22 Feb) | — | Full re-audit against `seo/AUDIT-BEFORE.md`; plan next quarter | — | Compare clicks, impressions, orders from organic vs week 1 |

## Weekly checks (15 minutes, Monday)

Search Console, last 7 days vs previous 7, India, web search:
1. Non-brand clicks and impressions (exclude queries containing "khilona").
2. Positions 8–20 queries: the cheapest wins.
3. Pages: indexed vs not indexed, and why.
4. Shopping tab: product snippets and merchant listings, valid vs invalid.
5. Core Web Vitals (mobile).
6. Merchant Center: approved products, free-listing clicks.
7. GA4: organic sessions → orders.

Re-run the validator after each deploy: `node apps/web/scripts/seo-validate.mjs --base https://www.khilonajunction.com --max 150`.
