# Keyword Research and Keyword-to-URL Map

**Date:** 24 Nov 2026

## Read this first: what this is and is not

- **No search volume, difficulty, click or position data is in this file.** None was available: Search Console needs your sign-in, and the keyword tools (Ahrefs, Similarweb) are not authorised in this session.
- The query list is carried forward from the SERP sampling of 18 Oct 2026 (`docs/seo-audit-2026-10/competitor-research.md`, `docs/seo-research-2026-10/india-keyword-research.csv`, 38 queries with sources). That sampling used a US-located search tool, not Google India.
- **What is new here:** every query is re-mapped against today's catalogue (749 products, up from 341 in October), and catalogue-driven opportunities that did not exist in October are added.
- Priorities are judgements from intent and catalogue depth, not from measured demand. **Validate with Search Console before investing in any P1.** The first thing to export is in GOOGLE_SEARCH_CONSOLE_REPORT.md.

## 1. One page per intent (the cannibalisation rule)

| Query type | Page type that should rank | Example |
|---|---|---|
| Brand ("khilona junction") | Homepage | `/` |
| Generic head ("buy toys online india") | Homepage | `/` |
| Product type ("remote control car for kids") | Category | `/categories/remote-control-rc` |
| Product type + modifier ("rc stunt car") | Subcategory | `/categories/remote-control-rc/<sub>` |
| Age ("toys for 3 year old") | Explore age page | `/explore/age/3-5-years` |
| Budget ("toys under 500") | Explore budget page | `/explore/budget/300-499` |
| Occasion ("birthday gifts for kids") | Explore occasion page | `/explore/occasion/birthday-gifts` |
| "Best …", "which …", "how to choose …" | Blog guide | `/blog/…` |
| A specific item | Product page | `/products/…` |

A blog guide must link to the category it discusses and must not use the category's head term as its own title.

## 2. Keyword-to-URL map (today's catalogue)

Product counts are from the live catalogue on 24 Nov 2026. "Oct" is the October count where the category existed.

| Cluster | Queries (seed list, unvalidated) | Target URL | Products | Priority | Note |
|---|---|---|---|---|---|
| Remote control | remote control car for kids; rc cars; rechargeable remote control car; rc stunt car; remote control robot toy | `/categories/remote-control-rc` + 8 subcategories | 132 (Oct 58) | P1 | Deepest category. Head terms belong to marketplaces; target modifiers through subcategories |
| RC guide | best remote control car under 1000 | `/blog/best-remote-control-cars-under-1000-for-kids` | — | P2 | Two RC posts overlap (`best-rc-cars-for-a-soon-to-be-4-year-old`). Keep both only if they stay distinct: budget vs age |
| Action figures | action figures for kids; anime action figures; superhero toys | `/categories/action-figure` | 110 (new since Oct) | **P1, new** | 110 products and no subcategories. Subcategories would create targets for modifiers |
| Action figure guide | best anime action figures under 1000 | `/blog/best-anime-action-figures-under-1000` | — | P2 | Exists |
| Musical | musical toys for babies; musical toys for kids; xylophone | `/categories/musical-toy` + 4 | 74 (Oct 26) | P1 | |
| Diecast | diecast model cars india; metal toy car for kids; 1:24 scale diecast car; die cast truck toy | `/categories/diecast` + 6 | 61 (Oct 34) | P1 | Collector queries return forums, not retailers: an opening for a clear scale guide |
| Diecast brands | hot wheels cars india; maisto; bburago | none | 0 | **Do not target** | No such products are stocked. A page for a brand you do not sell is misleading |
| Outdoor | outdoor toys for kids; sports toys | `/categories/outdoor-sports` + 6 | 60 (Oct 34) | P2 | |
| Soft toys | teddy bear online; soft toys for kids | `/categories/plush-soft-toys` + 4 | 48 | P2 | Marketplace-dominated head terms |
| Festival soft toys | hindu god soft toys; krishna soft toy; bal gopal soft toy | `/blog/best-hindu-god-soft-toys-online-india` + product pages | few | P2 | Niche where a specialist can rank. Count the current products first |
| Educational | educational toys for kids; learning toys for 5 year old | `/categories/educational-learning` + 3 | 41 | P1 | `/blog/educational-toys-for-kids` targets the same head term: retitle the post as a guide ("How to choose…") |
| Collectibles | pokemon cards india; collectible keychains; trading cards for kids | `/categories/collectibles` + 3 | 39 (Oct 9) | **P2, new** | Brand-name queries: ensure products are genuine and correctly branded before targeting |
| Arts & crafts | jewellery making kit for kids; craft kits for kids | `/categories/arts-crafts` + 3 | 32 | P2 | Post exists: `best-jewellery-making-kits-for-kids-online` |
| Dolls | dolls for girls; fashion dolls | `/categories/fashion-dolls` + 2 | 31 | P2 | |
| Baby | baby toys; toys for 0-12 months baby | `/categories/baby-toddler` (type) and `/explore/age/0-12-months` (age) | 30 | P1 | Split by intent as in §1 |
| Pretend play | kitchen set for kids; doctor set toy; pretend play toys | `/categories/role-pretend-play` + 5 | 27 | P1 | Post exists for kitchen sets |
| Building | building blocks for kids; magnetic tiles | `/categories/building-construction` **or** `/explore/interest/building-blocks` | 19 | P1 | **Two pages, one query.** Decide with Search Console data |
| STEM | stem toys india | `/categories/stem-toys` **or** `/explore/interest/stem` | 11 | P2 | Same duplication. Thinnest category |
| Age | toys for 1 year old; toys for 2 year old; gifts for 5 year old boy/girl; toys for 8-12 year olds | `/explore/age/*` (7 pages) | 558 products have an age | P1 | **191 products have no age and are invisible here.** Filling age data is the highest-leverage fix for this cluster |
| Budget | toys under 300; toys under 500; return gifts under 200 | `/explore/budget/*` (3 pages) | — | P1 | There is no "under 199" page; add one only if enough products qualify |
| Occasion | birthday gifts for kids; return gifts for kids birthday | `/explore/occasion/*` (2 pages) | — | P1 | |
| Festival | diwali gifts for kids; janmashtami gifts for kids; children's day gifts; christmas gifts for kids | Blog guides (3 Diwali/Navratri posts exist) | — | P2 seasonal | Children's Day (14 Nov) has passed; Christmas is next. See CONTENT_STRATEGY.md |
| Trust | BIS certified toys online | none | — | **Blocked** | Do not publish any BIS claim until certificate numbers are recorded per product |
| Generic | toys online india; buy toys online | `/` | 749 | P3 | Marketplace territory. The homepage should state it, not chase it |

## 3. Where a specialist store can realistically win

From the October SERP evidence, re-read against today's catalogue:

1. **Modifier queries** where marketplaces show a generic category: "rechargeable rc car", "rc stunt car", "1:24 diecast car", "musical toys under 500".
2. **Collector and hobby queries** that currently return forums: diecast scales.
3. **Gift queries with age + budget**, where dated, specific guides from small Indian stores already rank.
4. **Culturally specific products**: deity soft toys, festival gifts.

Not realistic: single-word head terms and third-party brand names.

## 4. What to measure first

1. Search Console → Performance → Queries, last 3 months, exported with pages. Replace this file's "unvalidated" labels with impressions and positions.
2. Pages with impressions and a position between 8 and 20: the cheapest wins.
3. Queries where two of your URLs alternate: the cannibalisation pairs in §2.
