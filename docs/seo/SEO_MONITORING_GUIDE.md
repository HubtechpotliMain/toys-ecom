# SEO Monitoring Guide

**Updated:** 24 Nov 2026. Describes the monitoring added in phase 2. It becomes active when phase 2 is deployed.

## Where to look

| Question | Screen |
|---|---|
| Is anything broken today? | Admin → SEO → **Daily health** |
| Which products need work, and what exactly? | Admin → SEO → **Product quality** |
| What does the stored catalogue data say overall? | Admin → SEO → **Dashboard** |
| How is search traffic doing? | Admin → SEO → **Google data** (after GOOGLE_INTEGRATION_SETUP.md) |
| What is Claude doing and spending? | Admin → AI Platform → **Claude drafts** and **Image alt text** |

## Daily health

**When:** once a day on the worker. "Run check now" starts one at any time; results appear about two minutes later because pages are fetched slowly on purpose.

**The score** is 100 minus a fixed penalty for each distinct problem (critical 25, high 8, medium 3, low 1). It counts known problems. It is not a Google score.

**Reading the list**

| Severity | Means | Act |
|---|---|---|
| Critical | Indexing or availability is at risk now: a `noindex` on a live page, robots.txt blocking the site, the sitemap or homepage down, the sitemap or feed empty | The same day |
| High | A real defect on some pages: a server error, a missing or wrong canonical, broken structured data, a sitemap that has drifted from the catalogue, robots.txt changed | This week |
| Medium | Missing meta descriptions, slow responses, stuck AI jobs, Claude spend near its ceiling, catalogue warnings | Plan it |
| Low | Heading structure, informational catalogue notes | When convenient |

"New" marks an issue that was not there in the previous run. "Getting worse" lists issues whose count rose by more than 10%.

**"Not checked in this run"** appears when a source could not be read. Not checked is never shown as passing.

### What it does not do

- It is **not a crawl**. It samples 14 pages a day, rotating through the catalogue, so a fault on one product can take weeks to surface. A fault in a template shows on the first run.
- It does not know whether Google has indexed a page. Only Search Console does.
- It does not check images load, or follow internal links. Both are in the backlog.

## Alerts

One message per run, and only for an issue that is **new, critical or high, and not a standing catalogue gap**. Known gaps stay on the dashboard; they are not re-sent daily.

Recipients come from the existing alert channels (admin → Analytics → Alerts → Channels: email or WhatsApp, each with a minimum severity). **With no channel set, the alert is emailed to every active admin.** Set one channel to control this.

The first run after deploy sends nothing: there is no earlier run to compare with.

## Common alerts and first steps

| Alert | First look |
|---|---|
| An indexable page is marked noindex | Open the URL. If it shows "not found" for a live product, the API failed when the page was rendered; open the product in admin and save it to refresh, then check the API health page |
| A live catalogue URL returns 404 | Same cause as above, usually |
| Product sitemap does not match the catalogue | `/sitemaps/products-0.xml`; then the product list API. A page-size limit emptied the sitemap once before |
| robots.txt changed | Read `/robots.txt`. If nobody changed it on purpose, treat it as an incident |
| Page returns a server error | Cloudflare Worker logs for `khilona-web`; API health |
| Claude spend is near its ceiling | Generation stops at the ceiling by design. Raising `AI_CLAUDE_BUDGET_USD` is your decision |

## Weekly routine (15 minutes)

1. Daily health: clear anything critical or high.
2. Product quality: pick the most common missing fact and have staff work through that list.
3. Claude drafts and Image alt text: review what is waiting.
4. Google data: read "losing clicks" and "seen often, rarely clicked". Change a title or description only for a page that appears there two weeks running.

## Monthly

Export nothing by hand yet: the score history is on the Daily health tab (up to 180 runs). A written monthly report is not built.

## If monitoring itself stops

Daily health shows the time of the last run. If it is more than a day old, the worker is not consuming the `seo` queue: check the Railway worker is up and that `QUEUE_MODE` is not `critical`.
