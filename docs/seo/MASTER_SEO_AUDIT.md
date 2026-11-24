# Master SEO Audit: Khilona Junction

**Updated:** 24 Nov 2026. This is the index and the current state. The evidence behind each line is in the 24 Nov audit set in `2026-11-24-mission/` (entry point `SEO_MASTER_AUDIT.md`); it is not repeated here.

**Limits that still apply:** no Search Console, GA4, Merchant Center account, keyword-volume or backlink data. No ranking, traffic or indexing figure appears in any of these documents.

## System inventory

| Area | State | Note |
|---|---|---|
| Titles, descriptions, canonicals, H1 per template | Works | Unique on all 13 templates sampled |
| 404 handling, host and case redirects | Works | |
| Faceted navigation: canonical to base listing, robots rules | Works | `page`, `brand`, `age` stay crawlable; sort and price filters blocked |
| Sitemap index, 7 children, 886 URLs | Works | Cached since phase 1. One image per product only |
| Category and subcategory caching | Works | Fixed in phase 1, verified live |
| Product structured data | Works | MRP, shipping, returns window. `ProductGroup` for variants on branch |
| Merchant feed | Works | 749 of 749, sale price and extra images. No GTIN on any item |
| Internal links from product pages | Works | Phase 1, verified live |
| Product metadata | Works | 30 of 30 sampled present and in range. Not rewritten |
| Claude content pipeline | Partly works | Built and guarded. Whether it is switched on in production is unknown |
| Storefront refresh on product edit | Partly works | Needs a matching `REVALIDATE_SECRET` |
| Image alt text | Missing data | 137 of 137 sampled gallery images have none. Batch tool on branch |
| Product facts | Missing data | 0 GTIN/MPN of 749; 365 placeholder brands; 191 without age; weight and manufacturer mostly absent |
| Product descriptions | Thin for some | 221 under 300 characters, 162 under 120 |
| Category copy | Thin for some | See `2026-11-24-mission/CATEGORY_SEO_AUDIT.md` |
| Brand pages | Needs cleanup | 41 brands, 14 with products |
| Daily monitoring | On branch | Phase 2 |
| Product quality scoring | On branch | Phase 2. Two older scores still exist and disagree; the new one is the transparent replacement but does not gate publishing |
| Product view counts | Inflated today | Server renders and feed refreshes count as views. Fixed on branch |
| Search Console, GA4, PageSpeed | Not connected | Integration on branch, waiting for credentials |
| Merchant Center account data | Not connected | Not built |
| Admin SEO metadata overrides | Unused | Stored, never read by the storefront |
| Homepage HTML weight | Open | 590 KB |
| Version history and rollback for AI content | Partial | Alt text only (on branch) |
| `CI` workflow | Failing | 17 old lint errors; does not block deploys |

## Priorities

| Priority | Item | Why |
|---|---|---|
| P0 | None open | The indexing and caching defects found on 24 Nov are fixed and live |
| P1 | Enter real product facts (GTIN, brand, age) | The largest remaining gap, and the one no tool can close. It limits Merchant listings and rich results |
| P1 | Alt text for about 3,400 photos | Accessibility and image search; cheap once approved |
| P1 | Connect Search Console | Every later decision should rest on it |
| P1 | Content for the 221 short descriptions | Before the credit expires on 3 Dec |
| P1 | Set `REVALIDATE_SECRET` | Edits appear in seconds instead of minutes |
| P2 | Category introductions, brand cleanup, Action Figures split | Listing pages are the main organic landing pages |
| P2 | Buying guides (six briefs ready) | `2026-11-24-mission/CONTENT_STRATEGY.md` |
| P2 | Gallery images in the sitemap; version history for content | Engineering |
| P3 | 404 cosmetics, blog index title, homepage HTML weight, CI lint | |

## Risks

| Risk | Mitigation |
|---|---|
| AI text stating facts the product record does not hold | Facts-only prompt, claims validator, draft-only, human approval |
| Alt text describing the wrong object | The model reports whether the photo matches the product and how sure it is; anything unsure is flagged and excluded from bulk approval; sample before the batch |
| A burst of requests caching "not found" pages (happened 30 Oct) | The health job fetches one page every two seconds; no crawl is run |
| Spend | Hard ceiling checked before every call; automatic drafting off by default with a daily limit |
| View counts dropping after deploy | Expected and explained in DEPLOYMENT_CHECKLIST.md §3 |
| The health job not running if the worker skips the `seo` queue | Check the Daily health tab the day after deploy |

## Documents

Current: `SEO_IMPLEMENTATION_REPORT.md`, `SEO_AUTOMATION_ARCHITECTURE.md`, `CLAUDE_API_USAGE_AND_COST.md`, `GOOGLE_INTEGRATION_SETUP.md`, `SEO_REMAINING_TASKS.md`, `SEO_TEST_REPORT.md`, `DEPLOYMENT_CHECKLIST.md`, `SEO_MONITORING_GUIDE.md`, `SEO_CONTENT_STRATEGY.md`.

Evidence (24 Nov): `2026-11-24-mission/` holds the technical, product, category, image, homepage, structured-data, internal-linking, keyword, competitor, content, social, Search Console and Merchant Center reports, with `data/product-inventory.csv` for all 749 products.
