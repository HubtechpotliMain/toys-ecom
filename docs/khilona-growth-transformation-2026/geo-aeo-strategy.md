# GEO / AEO strategy (AI Overviews, ChatGPT search, Gemini, Claude, Bing)

No AI-visibility monitoring tool is connected, so **no citation baseline exists**. The first action below creates one. `llms.txt` is not a ranking or citation lever for Google, and its effect elsewhere is unproven. It is not part of this plan.

## What answer engines need from KJ (and the current state)

| Need | State today | Action |
|---|---|---|
| A clear, consistent entity: who sells, where, under which name | Contact page and JSON-LD are consistent (Matosia Infotech, brand Khilona Junction, GSTIN, Kalkaji address). **Policy pages contradict them** (TECHPOTLI). `sameAs` empty. Brand query returns nothing. | Fix the policy text; add real `sameAs` profiles; earn brand mentions (PR plan) |
| Crawlable product facts | Product name, price, stock, age (when present), description and FAQs are server-rendered with Product JSON-LD | Fill structured attributes (battery, scale, size, piece count) so passages can be quoted precisely |
| Direct answers to real questions | 381 products carry FAQs; explore pages have FAQs; the site FAQ page is 74 words | Expand `/faq` with delivery, COD fee, returns and age questions, using the exact policy numbers |
| Pages that resolve | 97 product pages were briefly cached as "not found" during a crawl burst | Deploy the fix. AI crawlers fetch in bursts too. |
| Accurate, sourced guidance | no buying guides with first-party data | Briefs in `semantic-gap-analysis.md` |

## Content principles for citation-worthy passages

- Lead each section with a self-contained 40–60 word answer that names the product type, the age and the price band.
- Use numbers you own: price, pack size, scale-to-cm, run time from the box. Never invent test results.
- Cite authoritative sources for safety guidance (BIS and the Toys QCO for Indian safety marking), and link them.
- Keep one canonical page per question, to avoid splitting citations (see `keyword-to-url-map.csv`).

## Measurement (to set up)

1. Monthly manual prompt panel: 20 prompts across ChatGPT search, Gemini, Perplexity and Bing Copilot (e.g. "return gifts under 200 for 6 year olds India", "best rc car for 7 year old under 1000"). Record whether KJ is cited or mentioned, with the date. Store results in a sheet. This is the baseline.
2. In Search Console, track queries that show AI Overview impressions. Search Console blends these into normal performance data, so treat it as a proxy.
3. Referral traffic from chatgpt.com, perplexity.ai and gemini.google.com in GA4. This requires the consent decision in `analytics-consent-audit.md`, otherwise GA4 sees almost nothing.
