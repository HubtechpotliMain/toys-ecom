# SEO Content Strategy

**Updated:** 24 Nov 2026. The full strategy (topic clusters, a 12-week calendar, six article briefs, the linking plan for the 21 published posts) is in `2026-11-24-mission/CONTENT_STRATEGY.md`. Social plans are in `2026-11-24-mission/SOCIAL_MEDIA_STRATEGY.md`, keyword mapping in `KEYWORD_RESEARCH.md`. This page records what changed in phase 2 and what the working rules are.

## What exists

| Asset | State |
|---|---|
| 21 published blog posts | Live |
| Topic clusters and a 12-week calendar | Planned, not started |
| Six article briefs | Written; no drafts |
| Category introductions | Thin on several categories |
| Buying-guide links from category pages | Built in phase 2, on branch: 8 categories link to 14 existing posts (all 14 slugs and all 8 category slugs checked against the live site) |
| Social calendars and templates | Planned; no publishing integration exists, nothing was posted |

**No article, category introduction or social post was written or published by this work.** Search volumes are not quoted anywhere because no keyword-data source is connected.

## Phase 2 change: guides linked from categories

`apps/web/lib/seo/category-guides.ts` maps category slugs to post slugs. A guide appears on a category page only when the CMS currently lists that post as published, so an unpublished or renamed post drops out instead of linking to a 404.

| Category | Posts linked |
|---|---|
| Remote control | RC cars under ₹1000; RC cars for a soon-to-be 4-year-old; RC animals; robot toys under ₹1000 |
| Action figures | Anime action figures under ₹1000 |
| Musical toys | Musical toys under ₹500 |
| Plush and soft toys | Teddy bears for babies; Hindu god soft toys; soft-toy gifts |
| Educational | Educational toys for kids; learning toys for 5-year-olds; robot toys |
| Role and pretend play | Kitchen sets |
| Arts and crafts | Jewellery-making kits |
| Outdoor and sports | Outside toys |

To add a link: add the post's slug to the mapping. Blog posts have no category or tag field in the CMS, which is why the mapping is a file. Adding a tag field would let staff manage it in admin; that is a small backlog item.

**Not done:** the reverse direction. The posts themselves should link to the category and to specific products; that is an edit to each post in the CMS.

## Working rules for any new content

1. Start from a real question a parent asks, and one page that should answer it. If a page already targets it, improve that page instead of writing another.
2. Use only products that are in stock and have complete facts. Every statement about a product must match its product page.
3. Drafts by Claude go through the same pipeline as product content: stored facts in, draft out, a person checks and publishes. Nothing is auto-published.
4. No pages built only to hold a keyword. No near-duplicate "best X under ₹N" pages for every N.
5. Give each article a date, an author and links to the category and products it discusses.
6. Judge results with Search Console after it is connected: impressions and clicks for the page, over at least four weeks.

## Order of work

| # | Task | Depends on |
|---|---|---|
| 1 | Connect Search Console | GOOGLE_INTEGRATION_SETUP.md |
| 2 | Write real introductions for the categories flagged in the category audit | Staff, or a Claude task for categories (not built) |
| 3 | Add category and product links inside the 21 existing posts | CMS edits |
| 4 | Write the six briefed articles, one a fortnight | A person to check facts |
| 5 | Review after eight weeks with Search Console data | 1 |

## Social

Unchanged from the 24 Nov plan. Publishing needs each platform's own API access (Meta Graph API for Instagram and Facebook, YouTube Data API, Pinterest API) and your authorisation for each. None exists today, so the output remains drafts and calendars.
