# Homepage SEO Audit

**Date:** 24 Nov 2026 · **Source:** one live fetch of `https://www.khilonajunction.com/` and the storefront code.

## 1. Measured

| Element | Live value | Assessment |
|---|---|---|
| Status | 200, served from cache (`x-nextjs-cache: STALE`, refreshed in the background) | Good |
| Title | "Khilona Junction \| Premium Toys for Every Age" (45 chars) | Brand-led; carries no "buy toys online" intent |
| Meta description | "India's premium toy destination. Safe, joyful, expertly curated toys delivered across India. Shop by age, brand, and collection." (133 chars) | Fine; does not name any product category |
| Canonical | `https://www.khilonajunction.com` | Correct |
| H1 | "Khilona Junction — Premium Toys for Every Age" (one H1, visually hidden with `sr-only`) | Correct count. A hidden H1 is allowed; a visible one is a clearer signal to shoppers and crawlers |
| H2s | Shop by Category · Featured Products · New Arrivals · Shop by Age · Top Deals · Best Sellers · Join Khilona Junction Club | Clear hierarchy |
| Structured data | OnlineStore + WebSite | Valid; `sameAs` is empty |
| Product links in HTML | 36 | Good |
| Category links in HTML | 15 (all categories) | Good |
| Images | 106, of which 102 lazy, 2 high priority, 12 empty alt | Good |
| HTML size | 590 KB, of which about 198 KB is inline script data | Heavy |
| First byte (this fetch, from this machine) | 2.5 s | One sample from outside India; not a field measurement |
| Third-party image | 1 category tile from `m.media-amazon.com` | See IMAGE_SEO_AUDIT IMG-3 |
| Footer social links | Instagram, Facebook, YouTube, Pinterest, X | Present |

## 2. Findings

| ID | Priority | Finding | Recommendation | Status |
|---|---|---|---|---|
| H-1 | P1 | The title says who you are but not what a searcher wants. The SEO engine's own homepage template is "Buy Toys Online in India \| Khilona Junction", but the page overrides it with a hard-coded title (`apps/web/app/(shop)/page.tsx:55`). | Change the constant to **"Khilona Junction \| Buy Toys Online in India"** (43 chars): brand first, as now, plus the buying intent. | **Approval queue.** A two-line code change. Not made because there is no Search Console data on how the current title performs, and the brief says to keep existing content unless evidence supports a change. |
| H-2 | P2 | The meta description names no category. | Suggested (154 chars): "Buy toys online in India at Khilona Junction: remote control cars, diecast models, soft toys, musical and educational toys. Cash on delivery available." Check each claim before saving. | **Approval queue**, same file (`page.tsx`, the `description` below the title). |
| H-3 | P2 | `sameAs` is empty although the footer links five social profiles. | Set `NEXT_PUBLIC_SOCIAL_PROFILES` (comma-separated profile URLs) as a **build** variable on the `khilona-web` Worker. The code already reads it. | Owner: one build variable |
| H-4 | P2 | 590 KB of HTML. The inline data that hydrates the page repeats every product card. | Reduce cards per rail in the first render, or render lower rails without client hydration. Needs measurement before and after. | Not done. See REMAINING_TASKS.md |
| H-5 | P3 | No introductory text states what the store sells and who it serves. The H1 and section headings carry it alone. | Add two or three sentences under the hero or above the footer: what you sell, delivery across India, cash on delivery, returns. It must be true and short. | **Approval queue** (design and copy decision) |
| H-6 | P3 | The WebSite structured data advertised a search action on `/search`, which robots.txt blocks. | Removed. | **Fixed on branch** |

## 3. What the homepage should communicate (checked against what exists)

| Message | Present today? |
|---|---|
| What Khilona Junction sells | Partly: section headings and category tiles, no sentence |
| Who it serves | Yes: "for Every Age", Shop by Age |
| Why to trust it | Partly: trust bar and announcement strip (free shipping, COD, returns); 0 reviews exist |
| Which categories exist | Yes: 15 category links |
| How to discover and buy | Yes: category, age, deals and best-seller rails |

## 4. Not done, and why

- **No title or description was changed.** They are hard-coded in `apps/web/app/(shop)/page.tsx`, so changing them is easy, but there is no query data to justify it yet. The exact replacement text is in H-1 and H-2; on your approval it is a two-line commit.
- **No performance work on the homepage.** Field data (CrUX or Search Console Core Web Vitals) is not available, and a lab test from this machine does not represent Indian mobile users. Earlier measurements and fixes are in `docs/seo-research-2026-10/performance-baseline-and-optimization.md`.
