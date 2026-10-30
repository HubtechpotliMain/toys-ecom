# AEO / GEO strategy

Measurable vs speculative: only crawl access, server-rendered facts, structured-data accuracy and Search Console/analytics referrals are measurable. Citation by ChatGPT, Gemini, Claude or Google AI features cannot be promised, and no baseline AI-visibility sampling has been done (not performed this run).

Verified today: key content is server-rendered; robots.txt has a single `User-agent: *` allow with targeted disallows, so AI crawlers are not blocked; `llms.txt` was not checked (optional, no ranking effect). Org data is in `OnlineStore` JSON-LD.

Actions (P2): publish factual, sourced buying guides (age suitability, safety marks, battery/choking-hazard notes) with a named reviewer only if real; keep product facts consistent across page, JSON-LD and feed; add a visible shipping/returns summary matching the ₹49 under ₹300 rule; consider a minimal `llms.txt` as an experiment; sample 20 category-intent prompts monthly across engines and log which URLs are cited.
