# Search that understands India + product scroll that never stops

Plan for branch `feat/search-and-endless-feed` (worktree `.claude/worktrees/search-feed`, cut from deployed `origin/main` 2eb932af). Status: **approved by the owner on 26 Nov 2026 with the recommended defaults for D1-D9. Phase 2 in progress; step status is in section 5.**

Team: lead (PM + tech lead, the only writer) and six read-only specialists in `.claude/agents/kj-team/`. Every step in section 6 goes through the team loop: brief, research, scorecard, build, verify, fresh-context review, record.

Evidence labels used below: **measured** (run on this code or on production), **read** (traced in code, file:line), **assumption** (not yet checked; the check is named).

---

## 1. What we found (Phase 0)

### 1.1 Search failures, reproduced on the real code (measured locally, 25 Nov)

| Query | What the pipeline does today | Root cause |
|---|---|---|
| `गाड़ी` | normalised to `ग ड` | `normalizeQuery` replaces combining marks with spaces (`text/search-normalize.ts:31`); `tokenize` trims them (`:43`) |
| `गुड़िया`, `पिचकारी`, `remote वाली गाड़ी` | `ग ड य`, `प चक र`, `remote व ल ग ड` | same; the shredded text is also what gets cached and logged, so Hindi demand is invisible in analytics |
| `tedy ber` | corrector offers `teddy ber` at confidence 0.7 | `ber` is under `MIN_WORD_LENGTH = 4` so it is never corrected; the offer is dropped because `teddy ber` still finds 0 (`search.service.ts:145-150`) |
| `ladko ke liye bandook` | engine text `ladko bandook` | `ladko` unknown; relaxed pass uses `'last'`, which drops `bandook` and keeps `ladko` (`search.service.ts:163-168`) |
| `bday return gift` | passed through unchanged | no `bday` vocabulary; `'last'` never drops the first word |
| `pichkari` | passed through unchanged | missing vocabulary; one-word queries skip the relaxed pass |
| `gift for 5 saal ki ladki` | age 60-71 months, text `gift ladki` | `ladki` unknown; works only because the noun happens to come first |
| `remote wali gadi`, `puzle`, `gudiya` | filler stripped; `puzzle` at 0.9; synonym | working: must not regress |

Three of the zero-result queries share one cause: the relaxed pass runs on the **uncorrected** text and drops the **last** word.

Other facts that change the plan:
- Hindi script breaks in about twelve places, not one: junk-query test, identifier test, intent regexes (ASCII digits and keywords only, so `५ साल` is not an age), spell corrector lengths, cache keys, analytics, the fallback, and the dropdown's bolding, which slices by code unit and splits a consonant from its vowel sign (`SuggestionRows.tsx:20-25`). (read)
- Curated Hinglish terms (`gudiya`, `bandook`) are Meilisearch synonyms only. On the Postgres fallback they match nothing. (read)
- There is **no gender or audience field** on products and no pack-size field. Price and age are hard filters. (read)
- No request flag makes `GET /v1/search` skip logging, so production must not be used for testing. The existing eval harness stubs analytics and uses a `kjeval_` index prefix.
- Test baseline: the four existing search spec files pass, 80 of 80 (measured, 25 Nov, after building workspace packages).

### 1.2 Scroll and discovery

- Listings stop after 2 automatic batches (`use-load-more-products.ts:11`). `/search` uses numbered pages. Home ends at testimonials. (read)
- There are three listing implementations, and brand and collection pages have no paging at all. (read)
- The product card is not memoised and the grid re-adapts every product on every render, so each appended batch re-renders every card on screen. Removing the cap without fixing this will hurt slow phones. (read)
- The Back-restore snapshot stores every loaded product with no size cap, and its key includes the query string. (read)
- Cards never render the age badge (`card/types.ts:71` is unused), show no delivery line (the adapter drops `dispatchEta` and `freeDelivery`), show a rating with any number of reviews, and have no 2-line title clamp. (read)
- Home "Birthday", "Return Gifts" and "Festivals" tiles lead to 404s; nav "Birthday Gifts" is an empty collection; nav "Return Gifts" shows the whole catalogue. (measured on production by the customer researcher)
- The search placeholder advertises LEGO and Hot Wheels, which the store does not stock (`lib/search/search-constants.ts:39`). (read)
- The storefront sends `Permissions-Policy: microphone=()` (`apps/web/next.config.ts:124`), which blocks voice search until changed. (read)

### 1.3 Speed baseline (mobile 390x844, 4G throttle, 4x CPU; desktop 1440x900)

Measured on production, 25-26 Nov, **one cold run each**, headless Chrome. Mobile used a slow-4G profile (150 ms RTT, 1.6 Mbps down, 750 kbps up), which is harsher than typical 4G, and the laptop was CPU-saturated by other sessions, so read every timing as an **upper bound**. Each step re-measures before and after on a quiet machine.

| Page (mobile unless noted) | LCP | CLS | Main-thread blocking | Weight | Notes |
|---|---|---|---|---|---|
| Home | **13.5 s** (budget 2.5) | 0 at load, **0.43** after scrolling (budget 0.05) | TBT 5.9 s | 122 requests, 3.4 MB (2.5 MB images) | LCP is the hero image; scroll shift comes from `cv-auto` sections |
| `/categories/remote-control-rc` | **4.6 s** | 0.008 at load, **1.06** when a batch lands with the footer on screen | TBT 2.3 s | 100 requests, 2.7 MB | one batch = 40 products, about 4 s until cards appear |
| Same page, 120 products loaded | n/a | n/a | wishlist tap **1.2 s**, filter tap **0.56 s** (budget 0.2) | 30+ product-page prefetches of about 21 KB each | not yet taken at the 300 products the budget names |
| `/search?q=pichkari` | 5.0 s (text) | 0 | TBT 2.5 s | 90 requests, 1.1 MB | recovery chips start below the fold |
| `/search?q=rc car` | not valid (connection stall) | 0 | TBT 2.6 s | 95 requests | 24 products, then a plain "Next" link |
| Search overlay, `tedy` | n/a | n/a | slowest key event 128 ms | 1 request | suggestions 0.8 s after the last key; no dropped keystrokes; only "teddy" and the echoed typo, no products |
| Home (desktop) | not valid | 0 at load, **0.18** after scrolling | not valid | 132 requests, 3.3 MB | dropdown: `tedy` in 0.75 s, no dropped keys |

First-load JS today (gzipped, from the build manifest at 2eb932af): `/` 316 KB, `/categories/[slug]` 295 KB, `/search` 292 KB, shared 102 KB. The "+15 KB" budget is counted against these.

**What this means for the plan:**
- **The site is outside the LCP, scroll-CLS and INP budgets before we change anything.** Listings and search are the surfaces this project touches, so B1 must bring their scroll CLS and INP inside budget. Home LCP is a hero-image problem outside this project's features: decision D9.
- The performance engineer will veto any step that appends cards before two layout shifts are fixed: `cv-auto` sections without a reserved size, and the footer jumping when a batch lands. Both are now the first part of B1.
- Every visible card prefetches its product page. That is the suspected cause of the 1.2 s taps and it wastes data on slow phones. B1 switches to prefetch on intent (touch start / hover) only.
- Not measured: the "Load more" wall screenshot, desktop category and search pages. Other things seen: an inline-script error on every page (`__name is not defined`), and the search overlay prefetching four links that 404 (`/explore/interest/stem-learning`, `/explore/interest/cars-vehicles`, `/brands/hasbro`, `/brands/hot-wheels`), fixed in A8.

Baseline screenshots: `docs/plans/screens/baseline/` (18 files).

### 1.4 Pattern references (seen on 25 Nov, logged out, 390 px; patterns only, nothing copied)

- Only Amazon tells the shopper what it understood ("search instead for…") and admits a zero result. Flipkart, FirstCry and Myntra silently show unrelated products.
- Roman Hinglish is weak everywhere: `gadi` suggested wall clocks, mattresses and detergent. A toy-only catalogue lets us map `gadi` / `गाड़ी` to cars confidently and say so.
- None of Flipkart, Amazon or FirstCry has a mic on mobile web.
- FirstCry's dropdown fits toys best: thumbnail, age-scoped completions, a separate fill-in arrow.
- Myntra's home runs an endless 2-column feed; tiles take exactly one card slot.
- Published guidance (Baymard, NN/g, Smashing): restore loaded items and position on Back, rewrite the URL per batch, show viewed/total, announce new items, and keep the footer reachable. Baymard prefers "Load more" for footer reach; the owner has chosen continuous loading, so section 6 B1 handles footer reach another way.

---

## 2. Who we are building for

| Persona | What they type | What worries them | Where we fail them today |
|---|---|---|---|
| 1. Metro working mum, birthday gift, phone at night | `birthday gift for 4 year old girl`, `kitchen set`, `tedy bear`, `unicorn gift under 1000` | arrival before the party, age fit, small parts, returns | Birthday tile 404; no age or delivery line on cards; scroll stops |
| 2. Tier-2 father, Hinglish or voice | `remote wali gadi`, `गाड़ी`, `ladko ke liye bandook`, `500 rs gift`, `bat ball` | COD, delivery to his pincode, staying in budget | Hindi script returns nothing; `500 rs gift` returns 0 (price needs "under/tak"); no mic |
| 3. Bua / mausi, knows only age and budget | `gift for 5 saal ki ladki`, `2 saal ke bacche ke liye khilona`, `bhatije ke liye gift 1000 tak` | age fit, choking hazard, will the child like it | relation words not understood; gift finder not offered on zero results |
| 4. Return-gift buyer, about 15 children | `bday return gift`, `return gift under 100`, `return gifts pack of 12` | per-piece price, 15 units in stock, one delivery date | Return Gifts tile 404; `bday return gift` returns 0; only 1 product under ₹100, 32 under ₹200 |
| 5. Repeat buyer (**assumption**: a 31 Oct note recorded 16 buyers, 0 repeat) | `demon slayer kanao`, `diecast cars` | seeing the same toys again | home is fixed rails; nothing new below testimonials |

A sixth group shows in live trending: anime and collector shoppers (teens and adults). They are served by exact-name search, which already works and is on the no-regression list.

Research notes: Bain's How India Shops Online reports three in five new shoppers since 2020 come from tier-3 or smaller cities. The "about 21% of queries are Hinglish" figure in the brief could not be confirmed from the arXiv abstract; we treat the share as an **assumption** and measure it ourselves (step M1, then query 2b of the baseline SQL once Hindi text is no longer shredded).

---

## 3. Funnel baseline

No baseline can be computed from this machine: there is no local database and Docker is not installed. **Owner action:** run `docs/plans/search-and-endless-feed-baseline.sql` on production (read-only transaction, 9 queries) and send back the results.

| Funnel step | Tracked today? | Join key | Baseline |
|---|---|---|---|
| Session start, home view, PLP view, scroll depth, load-more, Back-restore | No first-party event | none | not measurable until M1 |
| Search performed | Yes, but every page/sort/filter render counts as a search, and the daily table is incremented twice | none on web | SQL 0-3 |
| Result click with position | Yes (`search.clicked`) | query + product, no visitor | SQL 4 |
| Reformulation, time to first click | No | needs a session key | not computable (SQL 5 shows the gap) |
| Product page view, add to cart, order | Yes | `guest_id` / `user_id` | SQL 7 |
| Search to cart / order | Aggregate only (same tab, 30 min) | query + product | SQL 6 |
| Checkout start | GA4 only, consenting visitors | none first-party | not measurable until M1 |
| Home rail impression / click | Partly (server-side at fetch, cache miss only) | `guest_id`, block | SQL 8 |

Consequence: the north star (orders per 100 sessions that use search or the home feed) has **no denominator today**. Step M1 adds it. Traffic is small, so order-level results will be early signals for weeks; volume metrics (zero-result rate, CTR@5, products seen) will be readable sooner.

Dark-pattern check (read): the deals countdown is already removed and "Only N left" shows real stock. Two unbacked claims remain and are fixed in C1: "Trending near you" with no location data (`PersonalizedHomeRails.tsx:54`) and a featured flag rendered as "Bestseller" (`card/types.ts:77`).

---

## 4. Metrics, guardrails and rollout

**North star:** orders per 100 sessions that use search or the home feed.

| Area | Metric | Target |
|---|---|---|
| Search | zero-result rate | at least halved against the M1 baseline |
| Search | CTR@5, time to first click | up |
| Search | reformulation rate | down |
| Search | search to add-to-cart, search to order | up (early signal only) |
| Scroll / feed | products seen per session, feed to product-page CTR, add-to-cart per 100 feed impressions | up |
| Scroll / feed | Back-restore success | ≥ 95% |
| Offline | golden eval: zero-result rate, success@5, MRR, auto-correction precision | improve or hold at every step, zero regressions on the working list |

**Guardrails (automatic stop rules):** performance budgets in section 7; JS error rate and API 5xx rate not above baseline by more than 20% relative; search/feed API P95 inside budget; bounce on home and listings not up by more than 10% relative; checkout-start rate and AOV not down by more than 10% relative. Any breach for two consecutive days: flag back to the previous stage.

**Flags** (API env vars, validated in `apps/api/src/config/env.schema.ts`; value `off`, `on` or a percentage `0-100`; default **on** outside production, **off** in production):

| Flag | Controls | Where it is evaluated |
|---|---|---|
| `SEARCH_HINGLISH_V2` | A2, A3a, A4, A5a | API, from the visitor's guest id header (the results page forwards it from its server render; the dropdown sends it through the proxy). While the flag is a percentage the search endpoints answer `Cache-Control: private`, so cached responses never mix variants |
| `SEARCH_LLM_REWRITE` | A5c | API; **off** everywhere until the owner says otherwise |
| `SEARCH_HYBRID` | A6 | API; **off**; needs the Meilisearch upgrade |
| `PLP_CONTINUOUS_SCROLL` | B1, A10/B2 | Web, read at runtime from `GET /v1/settings/public` |
| `HOME_FEED_ENABLED` | B3 | Web (same) and API (the endpoint returns 404 when off) |

Why runtime flags through the API: storefront variables on Cloudflare are build variables and a dashboard change alone does not rebuild. `settings/public` is already fetched with a 60 s revalidate, so a stop-rule flip reaches shoppers in about a minute.

**Bucketing:** `mix32(fnv1a(guestId + ":" + flagName)) mod 100` (`apps/api/src/common/utils/feature-flags.ts`; the extra mixing step was added when a test showed plain FNV-1a put the same visitors in the same buckets for two flags). Stable per shopper, independent per flag, no PII. A visitor without a guest id is treated as bucket 99 (last to get a feature).

**Staged rollout per flag:** 10%, then 50%, then 100%, at least 7 days per stage, compared against the pre-launch baseline. The final report will mark each result as statistically solid or an early signal.

---

## 5. Order of work and why

Ordered by (customer + purchase impact) ÷ effort. A1 is first by rule. M1 is second because without it nothing after can be shown to work.

| # | Step | Effort | Why here |
|---|---|---|---|
| 1 | **A1** Golden query set + offline evaluator | M | The gate for every search change |
| 2 | **M1** Measurement foundations (first half of A11) | M | Baseline must exist before behaviour changes; ships alone, changes nothing a shopper sees |
| 3 | **A2** Hindi-script safe pipeline | M | Every Hindi-script query goes from nothing to results |
| 4 | **A5a** Recall cascade core | S | About 15 lines fix three of the six measured failures |
| 5 | **A4** Hinglish intent + vocabulary | M | Relations, occasions, budgets, age phrases: the words personas 2-4 actually type |
| 6 | **B1** One `InfiniteProductGrid` + listings load continuously (B4 folded in) | L | The owner's "products stop" complaint; touches every listing visitor |
| 7 | **A5b** Zero-result recovery + dead gift tiles fixed | S | No dead ends; three home tiles stop 404ing |
| 8 | **A3a** Phonetic, short-word and phrase correction | M | `tedy ber` class; needs A1 to guard precision |
| 9 | **C1** The card decides the purchase | M | Age, delivery line, honest rating and badges on every surface, before the feed multiplies card views |
| 10 | **A10 / B2** Search results: continuous loading, removable intent chips, interpretation line | M | Reuses B1 |
| 11 | **A8** Autocomplete upgrade | M | Fix the listbox defect first, then richer rows |
| 12 | **B3** Home "Aapke liye" feed (API commit, then UI commit) | L | Largest build; needs B1, C1 and M1 |
| 13 | **A9** Voice search | M | Needs A2; needs the microphone policy decision |
| 14 | **A11b** Analytics loop | M | Dashboard metrics and the weekly zero-result list |
| 15 | **A3b** Learn from shoppers' rewrites | M | Needs M1 data and a storage decision |
| 16 | **A7** Ranking that learns | L | Needs weeks of M1 data to be honest |
| 17 | **A6** Hybrid search experiment | L | Needs the Meilisearch upgrade decision |
| 18 | **X1** Quick add-to-cart experiment | S | Behind its own flag, after C1; owner decision |

---

## 6. Steps: change brief + impact scorecard

Scorecard lenses: **C** customer, **P** purchase, **U** usability, **F** performance. Any 🔴 would mean redesign before coding; none remain. Each 🟡 carries its mitigation.

### A1. Golden query set + offline evaluator
- **Problem:** search changes are judged by hand; the existing 133-query set is synthetic and has no saved baseline or diff.
- **Hypothesis:** with a per-query diff against a saved baseline, no later step can regress a working query unnoticed.
- **Options:** (a) extend the existing `scripts/search/relevance-eval.ts` (chosen: it already stubs analytics, enforces the `kjeval_` prefix and a read-only DB session); (b) a new harness against a hand-made fixture catalogue (rejected: would not reflect the real catalogue).
- **Build:** `apps/api/test/search/golden-queries.json` (about 100 queries: the seed list, the 20 persona queries, the working list); expectation types `mustReturnCategory`, `mustContainTerm`, `mustCorrectTo`, `zeroWithRelated`, `mustNotContain`, `honestZero`; add MRR, auto-correction precision, `--compare` with exit 1 on any pass-to-fail; script `pnpm --filter @toy-ecom/api search:eval`; baseline saved to `apps/api/test/search/golden-baseline.json`.
- **Risk:** the eval needs a Meilisearch and a catalogue, and Docker is not installed here. See decision D1.
- **Scorecard:** C 🟢 guards real queries · P 🟢 indirect · U 🟢 none · F 🟢 offline only.
- **Acceptance:** baseline saved before any change; working-list queries pinned; pure-text expectations also run in Vitest without services.
- **Files:** `apps/api/scripts/search/relevance-eval.ts`, `relevance-queries.ts`, `apps/api/test/search/*`, `apps/api/package.json`.

**A1 as built (26 Nov 2026).**
- **Run it:** `pnpm --filter @toy-ecom/api search:eval` (compare with the baseline; exit 1 on a failed gate), `-- --save-baseline` (replace the baseline), `-- --only hindi` or `-- --no-compare` (look around; not a gate). Needs the Meilisearch 1.11.3 binary at `~/.cache/kj-search-eval/` (not in the repository).
- **Set:** 110 queries in `apps/api/test/search/golden-queries.json`: the owner's seed list, the 20 persona queries, and head queries that already work. Four are pinned as the working list (`remote wali gadi`, `puzle`, `gudiya`, dropdown `kichen`). Each failing query names the step expected to fix it.
- **Catalogue:** a frozen copy of the public catalogue (768 products, 605 with a subcategory, taken 26 Nov) in `catalogue-snapshot.json.gz`. Public fields only, so there are no keywords, descriptions, SKUs, dimensions, popularity or admin synonyms. Recall on it is a lower bound on production and top-5 order is not production order; it compares one code version with another.
- **Gate:** fails on a query that passed and now fails, a working-list failure, a worse headline metric (zero-result rate, success@5, MRR, auto-correction precision, honest answers), a query added, removed or renamed without re-saving the baseline, or a missing baseline. Re-saving a baseline that would hide a regression is refused unless `--accept-regressions` is given (owner's call).
- **Baseline on today's code** (`golden-baseline.json`, measured on commit f32b770c)**:** 65 of 110 pass; zero-result rate 31.6%; success@5 67.4%; full expectation met 56.8%; MRR 0.670; auto-correction precision 5 of 5 (small sample); honest answers 73.3%; working list 4 of 4. By group: Hindi script 0 of 12, Hinglish 3 of 16, persona 7 of 18, English typos 9 of 13, intent 4 of 7, head queries 27 of 27. All six failures the owner measured on production reproduce.
- **Faithful "before" baseline (26 Nov, owner go-ahead given; read-only production database session + a temporary `kjeval_` index on the production Meilisearch, deleted afterwards and verified gone):** 70 of 110 pass; zero-result rate 22.1%; success@5 75.8%; full expectation met 62.1%; MRR 0.753; auto-correction precision 6 of 6; working list 4 of 4; Hindi script 0 of 12, Hinglish 4 of 16, persona 8 of 18. Saved as `golden-baseline.database.json`. It also settled an open fact: **production runs Meilisearch 1.9.0** (the brief said 1.11), which supports `frequency`. Production data scores higher than the snapshot (70 vs 65) because of keywords and descriptions, and shows faults the snapshot cannot: `500 rs gift` shows a ₹1,121 product, `newborn toys` shows a toy rated 5-8 years, `pencil box` shows crayons with no "not stocked" note.
- **Not done in A1:** the faithful "after" run is still to come (owner go-ahead needed again at that point). A real-SKU identifier query is not in the set because SKUs are not public; the October `relevance-eval.ts` still covers SKUs in database mode and was left unchanged.
- **Files actually changed:** new `apps/api/scripts/search/golden/*` (7 files), `apps/api/test/search/*`, `apps/api/test/search-golden.spec.ts`, `search-golden-gate.spec.ts`, `apps/api/package.json` (two scripts), and `engines/search-vocabulary.service.ts` (`loadSources()` extracted so the eval can feed the same vocabulary builder; no behaviour change).

### M1. Measurement foundations
- **Problem:** no session id anywhere; web searches carry no visitor key; every page render counts as a search; the daily table double-counts.
- **Who:** every later decision. Without it, endless scroll on search would itself inflate "searches" and falsify before/after rates.
- **Hypothesis:** one session id plus list attribution carried from list to product page to cart to order makes the north star and every search and feed metric computable.
- **Options:** (a) extend first-party events through the existing `POST /v1/analytics/events/batch` (chosen: works without marketing consent, already built, unused by web); (b) rely on GA4 (rejected: consent-gated, near-empty since 30 Oct).
- **Build:** per-tab `sessionId` (sessionStorage, 30 min idle); the search server render forwards guest and session ids and gets back a `searchId`; a search is counted only at offset 0, later pages become `search.page_loaded`; one writer for `search_analytics_daily`; new events `session.started`, `list.impression` (≥50% visible for ≥1 s, batched, flushed on idle and `pagehide`), `list.click`, `checkout.started`, `nav.back_restore`, `search.recovery_click`; `product.viewed` and `cart.item_added` gain `surface`, `listId`, `position`. No query text, URL, phone or email in any payload.
- **Risk:** consent. Decision D6. If a table change turns out to be needed I stop and ask (no migration without approval).
- **Scorecard:** C 🟢 invisible · P 🟢 makes purchase impact provable · U 🟢 none · F 🟡 one small batched beacon per page; mitigation: `sendBeacon`, at most one flush per 5 s, measured under 1 KB gz of JS.
- **Acceptance:** SQL for north star, CTR@5, reformulation and scroll depth written and run on local test data; searches no longer double-counted; Vitest for batching and the offset-0 rule.
- **Files:** `apps/web/lib/analytics/*`, `components/search/SearchResultsClickTracker.tsx`, `app/(shop)/(listing)/search/page.tsx`, `apps/api/src/modules/search/search.controller.ts`, `search.service.ts`, `engines/search-analytics.service.ts`, `modules/analytics/*`.

**M1 research (26 Nov, kj-conversion-analyst and kj-ux-designer, read from source; nothing run).**
- **Batch endpoint** `POST /v1/analytics/events/batch` (`analytics.controller.ts:65-80`, DTO `dto/track-event.dto.ts:15-63`): public, optional auth, 50 events per call, 16,384 bytes of `properties` each; fields `eventName`, `sessionId?`, `anonymousId?`, `idempotencyKey?`, `occurredAt?`, `properties?`; unknown top-level keys are a 400. Names are checked against `ANALYTICS_EVENT_CATALOG` (`analytics.constants.ts:3-31`, enforced in `events/analytics-event-gateway.service.ts:84-94`): only `checkout.started` is listed today, so the six new names must be added. Rows go to `event_tracking` (`session_id` column, jsonb `metadata`). Only the mobile app calls it; the web never does.
- **Double count:** writer 1 is `logDailySearch` / `logClick` (`search.repository.ts:125-161`, called from `engines/search-analytics.service.ts:62-99`); writer 2 is `EventProcessorService` (`analytics/engines/event-processor.service.ts:65-77`) reacting to the event the same method emits. Clicks are doubled too. Writer 2 does not lower-case.
- **Search options:** the controller passes `userId`, `guestId` (`X-Guest-Id`), `source`, `exact` (`search.controller.ts:171-178`); no `sessionId`. Offset reaches `search()` but not `track()` (`search.service.ts:307-335`). `search_logs` has `session_id`; its insert returns nothing (`search.repository.ts:115-117`), so a `searchId` means supplying the row id.
- **Caching:** `GET /search` answers `Cache-Control: public, max-age=30, s-maxage=60` (`search.controller.ts:149`). Server renders are uncached and Redis hits still count, but a browser repeat within 30 s through `/api/proxy` never reaches the API. No CDN rule for it is in the repository; rules on the API host are unknown.
- **Web:** `lib/analytics/*` only serves GA4, GTM and Meta. First-party calls already run with no consent check (`/search/events`, `/products/:slug/view`, recommendation clicks). Guest id is the `guest_id` cookie minted in `middleware.ts:248-282`; `/api/proxy` injects `X-Guest-Id` (`app/api/proxy/[...path]/route.ts:146-157`); the search server render forwards no visitor key (`search/page.tsx:38-50`, `lib/api.ts:147-151`; `getGuestId()` is in `lib/auth-server.ts:27-30`). No session or per-tab id exists anywhere. Search attribution keeps the raw query in sessionStorage `kj_search_attribution` (`lib/search/search-attribution.ts`). Checkout start can be observed in `components/checkout/CheckoutShell.tsx:143-149`; Back-restore is decided at `hooks/use-load-more-products.ts:157-176`. Test style to copy: `lib/__tests__/banner-impressions.test.ts` (injected `send` and `schedule`).
- **No migration is needed:** `session_id` exists on `search_logs`, `event_tracking` and `cx_events`; the guest id fits `anonymous_id`; `surface`, `listId`, `position` fit the jsonb columns.
- **Corrections to the M1 build above:** (1) the server cannot read a per-tab session id, so the search render forwards only the guest id and gets a `searchId` back; a small client component ties `searchId` to the session through the batch sender. (2) `product.viewed` and `cart.item_added` must not be re-sent through the batch endpoint (it would double-count `product_analytics_daily`), and adding fields to the cart POST would 400 until the API is deployed; list attribution travels as its own `list.click` event instead, joined by session. (3) Default `anonymousId` from `X-Guest-Id` in `trackBatch`, so guest orders join sessions. (4) Assumption to check: beacons through `/api/proxy` share the per-IP throttle (300 per minute) with cart and checkout calls, so the sender must stay well under it.

**M1 as built (26 Nov 2026). Not behind a flag: nothing a shopper sees changes.**
- **API:** a search is logged once, when its first page is asked for (page 2 and later batches are not new searches). The response carries `searchId` (the `search_logs` row id; per request, never cached). `search_analytics_daily` has one writer again (the event processor was adding every search and click a second time). The events endpoint accepts `session.started`, `list.impression`, `list.click`, `nav.back_restore`, `search.viewed`, `search.recovery_click` (and the existing `checkout.started`), takes the visitor from the guest header, and no longer accepts a user id from the request body.
- **Storefront:** a per-tab visit id (`lib/analytics/session.ts`: sessionStorage, 30 idle minutes, not a cookie) and a batched sender (`lib/analytics/first-party.ts`: at most one small request every 5 seconds, when idle, and a beacon when the page is hidden). An allow-list in code limits events to ids, positions and counts; free text is dropped. Wired now: visit start (shop layout, on idle), search viewed (by `searchId`), search result click with position, checkout start, Back-restore of a list. `list.impression` and list clicks on category pages arrive with B1, which builds the grid they belong to.
- **Privacy fix found on the way:** an email pasted into the search box was being stored, because the "@" was stripped before the sensitive-text check. Phone numbers, emails and order numbers are now checked on the text as typed and are logged in no table.
- **Not done / not verified:** the metric queries (`docs/plans/search-and-endless-feed-metrics.sql`: north star, zero-result rate, CTR@5, reformulation, Hindi share, checkout reach) are written against the schema but have not been run, because there is no local database. `product.viewed` and `cart.item_added` were left as they are (see the research note above), so search-to-cart still uses the existing per-tab attribution. Whether a CDN in front of the API caches `/v1/search` is still unknown; if one does, cached answers reuse a `searchId` and under-count searches.
- **Consent (D6):** these events are first-party, carry no personal data and use no cookie, like the search and product-view events the storefront already sends; they do not wait for marketing consent.
- **Tests:** API `search-measurement.spec.ts` (16), storefront `first-party-analytics.test.ts` (16) and `SearchResultsClickTracker.test.tsx` (5).

### A2. Hindi-script safe text pipeline
- **Problem:** any Devanagari query is destroyed before the engine sees it.
- **Hypothesis:** keeping marks and mapping Hindi words onto catalogue words turns every Hindi-script toy query into results, and voice (A9) becomes possible.
- **Options:** (a) reviewed Hindi-to-English toy dictionary (about 150 entries) plus a small rule-based transliteration table feeding the existing one-way terms (chosen); (b) index Hindi product names (rejected: no Hindi catalogue content exists); (c) a translation API per query (rejected: paid call in the shopper's path).
- **Build:** NFC + `\p{M}` kept in `normalizeQuery` and `tokenize`; grapheme-safe length and slicing; Devanagari digits folded to ASCII; `text/hindi-lexicon.ts` and `text/devanagari-translit.ts`; fillers (`खिलौना`, `के लिए`, `वाली`); the response carries `understood: { from: "गाड़ी", as: "car" }` so the page can say "Showing results for **car** (गाड़ी)"; analytics stores the original text; dropdown bolding by grapheme (`Intl.Segmenter`).
- **Risk:** a wrong dictionary entry sends shoppers to the wrong toys. Mitigation: every entry checked against the eval index; the interpretation line always shows what we understood with a way back.
- **Scorecard:** C 🟢 persona 2 unblocked · P 🟢 zero results become results · U 🟢 shopper sees what was understood · F 🟢 two in-memory lookups, no network.
- **Acceptance:** tests for `गाड़ी`, `खिलौना`, `गुड़िया`, `पिचकारी`, `remote वाली गाड़ी`, `५ साल`; ten of the twelve Hindi-script golden queries pass (`पिचकारी` and `५ साल के बच्चे के लिए खिलौना` also need A4, like their Latin twins); works on the Postgres fallback because the rewrite happens before retrieval.
- **Files:** `text/search-normalize.ts`, `text/query-plan.ts`, `text/search-intent.ts`, two new text files, `search-response.ts`, `apps/api/test/search-text.spec.ts`, `apps/web/components/search/overlay/SuggestionRows.tsx`, `SearchResultsParts.tsx`.

**A2 as built (26 Nov 2026).**
- **Always on (a bug fix):** `normalizeQuery` and `tokenize` keep the marks that belong to a letter, fold Hindi digits (५ to 5), remove joiners, and cut long input by whole characters. A Hindi query is now logged as typed, so Hindi demand shows up in analytics even with the feature off. Marks with no letter (emoji selectors, keycaps) are dropped, so `car ❤️` is still `car`.
- **Behind `SEARCH_HINGLISH_V2`:** a Hindi-script query is read into Latin letters before intent, spelling and retrieval: a reviewed dictionary (about 190 entries: product words mapped to the catalogue's own word, function words mapped to their Hinglish spelling, 5 phrases) with rule-based transliteration as the fallback. The response carries `understood: { from, as }` and the results page says "Showing results for **car** (गाड़ी)". The dropdown completes a half-typed Hindi word when it is unambiguous (गाड़ to car).
- **Safety rules added after review:** a word that was only transliterated is a guess, so a spelling correction to it is offered and never applied (घड़ी, a watch, was being turned into `gadi` and shown as cars). Signs that read as nothing are junk, not an empty search over the whole catalogue. The adult-content block reads Hindi script. Every product entry in the dictionary must find a product in the catalogue snapshot (a test enforces it; it caught `lion` and `fish`, which only exist inside "Lionel" and "Fishing").
- **Rollout mechanics (changes section 4):** the API decides the variant from the visitor's guest id header, the results page now forwards that id from its server render, and `/v1/search` and `/v1/search/autocomplete` answer `Cache-Control: private` while the flag is a percentage, so a shared cache cannot hand one variant to the other. Flags default on only when `NODE_ENV` is `development` or `test`; unset or anything else counts as production (off).
- **Measured:** golden eval 81 of 116 (65 of 110 before; six Hindi queries were added from the review), Hindi script 16 of 18, zero-result rate 31.6% to 21.0%, success@5 67.4% to 78.0%, MRR 0.670 to 0.779, no regression, auto-correction precision unchanged at 5 of 5. Latin queries give the same answer with the flag on or off (test).
- **Left for later steps:** `पिचकारी` and `५ साल के बच्चे के लिए खिलौना` need A4; Hindi words outside the dictionary mostly reach nothing yet (the transliteration is a fallback, and A3a's phonetic matching should lift it); the Postgres fallback path was not run.

### A5a. Recall cascade core
- **Problem:** the relaxed pass drops the wrong word and ignores the correction.
- **Hypothesis:** dropping the least informative word, on the corrected text, fixes `tedy ber`, `ladko ke liye bandook` and `bday return gift` without touching queries that already work.
- **Options:** (a) Meilisearch `matchingStrategy: 'frequency'` (chosen; the gateway type and meilisearch-js 0.45 already accept it); (b) our own rule that drops tokens unknown to the catalogue vocabulary (used for the Postgres fallback, where `matchingStrategy` is not read at all).
- **Build:** order becomes exact, confident correction, prefix last word, `frequency` on the corrected text, intent-only (age/budget filters with empty text), related categories. Relaxed results stay labelled.
- **Risk / assumption:** that `frequency` drops zero-document terms first. **Measured 26 Nov on the local eval index (Meilisearch 1.11.3): it does.** `ladko bandook` 0 with `all` and `last`, 9 with `frequency`; `rubik cube` 0 / 0 / 1; `chhota bhalu` 0 / 0 / 14; `bday return gift` 0 / 0 / 8; `tedy ber` stays 0 (needs A3a). Two spec lines pin `'last'` and are updated on purpose.
- **Scorecard:** C 🟢 · P 🟢 fewer dead ends · U 🟢 partial matches stay labelled · F 🟡 one extra engine call only on would-be-zero queries; mitigation: capped at 2 extra calls, P95 checked against 300 ms.
- **Acceptance:** cascade-order unit test; golden eval up, zero regressions; fallback path test.
- **Files:** `search.service.ts`, `engines/product-retrieval.service.ts`, `apps/api/test/search-engine.spec.ts`, `search-relevance.spec.ts`.

**A5a as built (26 Nov 2026), behind `SEARCH_HINGLISH_V2`; with the flag off the old `last` pass runs unchanged.**
- When nothing matches every word and the store has no "not stocked" note or spelling suggestion to show, `SearchService.recover` tries, one engine call each: (1) the informative words only: the ones the catalogue vocabulary knows, minus bare numbers (`informativeText`), relaxed further by Meilisearch's `frequency` strategy if needed; (2) the same on the corrected spelling, when a correction exists and is not a transliterated guess and the shopper did not ask for the exact words; (3) the filters alone (the age or budget we understood). The answer is always labelled as a partial match; step 2 also says which spelling the results are for.
- **Why not `frequency` alone:** it keeps rare words. On the eval index `stem toys 8+` kept "8" and dropped "stem" (results: an 8-key xylophone). Dropping unknown words and bare numbers first fixed it and also works on the Postgres fallback, which ignores matching strategies.
- **Also fixed:** a relaxed answer now stays relaxed on page 2 and later (it was only applied at offset 0, so page 2 of a partial match was empty).
- **Cost:** at most three extra engine calls, only for a query that would otherwise return nothing.
- **Measured (golden eval, snapshot):** 85 of 116 (81 before); zero-result rate 21.0% to 2.0%; success@5 78.0% to 97.0%; MRR 0.779 to 0.967; no regression; auto-correction precision 6 of 6. Newly passing: `rubik cube`, `ladko ke liye bandook`, `chhota bhalu`, `return gifts under 100`. `tedy ber` now shows teddy bears under "teddy ber" (the full "teddy bear" correction is A3a).
- **Metric definition changed with this step:** auto-correction precision now asks whether an applied correction led to a relevant product in the first five, instead of whether it matched the exact expected spelling (that stricter check stays in each query's pass rule). Under the old definition this step would read 5 of 6, because "teddy ber" is not "teddy bear".

### A4. Hinglish intent + vocabulary
- **Problem:** `ladki`, `bhanji`, `bday`, `return gift`, `sasta`, `500 rs`, `dedh saal`, `newborn` are plain unknown words today.
- **Hypothesis:** reading these as intent, not text, moves relaxed matches to clean ones and returns results for occasion and budget queries.
- **Options for audience words:** (a) strip from the text match and keep as gift intent, no ranking change (chosen for now: **no product carries an audience tag**, so a boost would have nothing to act on); (b) infer audience from category (rejected: stereotyping); (c) add an audience dimension and tag products (owner decision D4; may need a migration).
- **Build:** reviewed lists in the style of `curated-synonyms.ts`: audience and relation words (gift intent), occasions (`bday`, `janamdin`, rakhi, diwali, holi, christmas, children's day), "return gift" (default cap ₹300 from config, boost pack/set/combo words, use `occasion:` dimension slugs where products are tagged), budget words (`sasta`, `kam daam` sort price ascending; bare `500 rs`; `1,000` with a comma), age phrases (`dedh saal`, newborn, infant, toddler, teen); one-way terms also rewritten at query time so they work on the fallback. Every entry is checked against the catalogue; none may point at words that return nothing.
- **Risk:** `5 year old girl` currently swallows `girl` silently: fixed here. Only 1 product is under ₹100, so `return gift under 100` gets an honest near-empty answer plus "under ₹200" and "under ₹300" chips.
- **Scorecard:** C 🟢 personas 2-4 · P 🟢 · U 🟢 intent shown as chips · F 🟢 regex and set lookups.
- **Acceptance:** intent parser tests per phrase; golden Hinglish block passes; no regression in the working list.
- **Files:** `text/search-intent.ts`, `text/curated-synonyms.ts`, new `text/hinglish-intent.ts`, `text/query-plan.ts`, `search.constants.ts`, tests.

**A4 as built (26 Nov 2026), behind `SEARCH_HINGLISH_V2`.**
- New `text/hinglish-intent.ts` reads, and removes from the text match: a bare budget ("500 rs", "₹500", "1,000", "1k"), "sasta" / "cheap" / "kam daam" (lowest price first), ages in words ("dedh saal", newborn, infant, toddler, teen, "8+"), occasions (birthday / bday / janamdin, rakhi, diwali, holi, christmas, children's day), "return gift" (a ₹300 cap unless the shopper names a budget), relations and boy / girl words, and "gift" itself. The old reader (`search-intent.ts`) is untouched and still runs first, so the flag-off pipeline is unchanged.
- **Audience words never filter or rank** (decision D4): they are recorded on the intent and dropped from the text. A lone "girls" is still searched as a word.
- When only filler is left and an age, budget or gift was understood, the filters are the whole question: `5 saal ke bacche ke liye khilona` returns toys for age 5, not a search for the word "khilona".
- New Hinglish product words (haathi, bandar, jahaj, jhula and others) are rewritten in the query, not added as index synonyms, so they follow the per-visitor flag and work on the Postgres fallback. "Not stocked" pointers for pichkari, water gun, Chhota Bheem and pencil box. Tests check every rewrite and every pointer against the catalogue snapshot.
- **A requested sort is now a real sort (with the flag on):** Meilisearch applies a sort only inside each relevance tier, so "lowest price first" was not in price order (`sasta rc car` listed a ₹806 car among the first five). Retrieval now reads all matches once (ids and sort fields, up to 1,000) and orders them itself. The index's returned fields gained the sort fields; an index still on the old setting keeps the engine's order, so deploy order does not matter. This also fixes "Price: low to high" chosen in the sort menu.
- **Normaliser, always on:** "1,000" is one number (it was read as "1 000", a ₹0 budget); a plus after a number is kept ("8+"); "₹" is kept.
- **Measured (golden eval, snapshot):** 112 of 116 (85 before); full expectation met 73% to 96%; honest answers for not-stocked and junk 75% to 100%; zero-result rate 2.0%; MRR 0.984; no regression. The four still failing belong to A3a (`tedy ber`, `tedy bear`, `magnatic tiles`) and A8 (the `tedy` dropdown).
- **Not done:** no ranking boost for audience or for packs in return gifts (nothing in the index to act on); occasion words do not use the `occasion:` collections (membership is not public, so it could not be evaluated here).

### B1. One `InfiniteProductGrid`, and listings that keep loading
- **Problem:** loading stops after 2 batches; three separate listing implementations; un-memoised card; unbounded snapshot.
- **Who:** every visitor to a category, `/products`, brand, collection or age page.
- **Hypothesis:** continuous loading raises products seen per session and listing-to-product-page clicks, with no speed loss if cards are memoised and long grids use `content-visibility`.
- **Options:** (a) remove the cap in place (rejected: every card re-renders per batch, snapshot grows without bound); (b) one shared grid + `useInfiniteProducts` hook with the existing safeguards kept (chosen); (c) a "Load more" hybrid as Baymard prefers (not chosen: the owner asked for no wall; footer reach is handled below).
- **Build, part 1 (foundation, own commit, before the cap comes off):** reserve the size of `cv-auto` sections and stop the footer jumping when a batch lands (measured CLS 1.06); card links prefetch on intent only, not on visibility (30+ prefetches measured during one scroll); measure tap latency again at 120 and 300 products.
- **Build, part 2:** adapt each product once when its batch arrives; `React.memo` card with stable keys; `startTransition` for appends; prefetch about 1.5 screens early, never on Save-Data or 2g; error state with inline retry and exponential backoff; `?page=N` via `history.replaceState` as batches enter view; real `a rel="next"` links kept for crawlers and no-JS; snapshot capped at 300 minimal card records, quota-safe, key without `page`; `content-visibility: auto` + `contain-intrinsic-size` on rows past 120 cards, row virtualisation only if INP is still over 200 ms at 300 products; "Showing 1-96 of 312"; "Back to top" pill after 2 screens; `aria-live` "24 more toys loaded"; a "Skip product list" link so keyboard and screen-reader users reach the footer at once. Brand, collection and age pages become thin wrappers.
- **Batch size:** stays equal to the server page size (40 on category pages, 24 on `/products`) so `?page=N` stays truthful and **no SEO behaviour changes**. Decision D3.
- **Risks:** footer unreachable until the true end (catalogue is finite; plus the skip link and back-to-top); closing the search overlay calls `history.back()`, which the hook may read as a Back navigation (QA to confirm, fix if real).
- **Scorecard:** C 🟢 · P 🟢 more products seen · U 🟡 footer reach, mitigated above · F 🟡 today's listing already misses INP (1.2 s taps at 120 products) and scroll CLS; part 1 must bring both inside budget before part 2 ships, proven by the 300-product test. If part 1 cannot get there, the cap stays and I come back to you.
- **Acceptance:** Vitest for unlimited loading, de-dupe, error + backoff, Back-restore, URL sync; Playwright scrolls 10 batches with no tap and Back returns to the same card; INP ≤ 200 ms at 300 products on the throttled phone; CLS ≤ 0.05; extra JS measured.
- **Files:** new `components/products/infinite/*` (hook, snapshot store, memo card row, grid, status footer; each under 500 lines), `hooks/use-load-more-products.ts`, `ProductListingLoadMore.tsx`, `ProductGrid.tsx`, `lib/plp-pagination.ts`, `components/discovery/DiscoveryProductSection.tsx`, brand and collection pages, tests.

**B1 as built (26 Nov 2026), behind `PLP_CONTINUOUS_SCROLL`. Performance check not finished: see "Not done".**
- One list component for category pages, `/products`, brand pages and age / interest pages (`ProductListingLoadMore`, hook `use-load-more-products`). The planned new `components/products/infinite/*` folder was not needed: the existing component and hook were extended instead, so there is still one implementation.
- **With the flag on:** the next batch is asked for when the last product is about a screen and a half away (not at all early on Save-Data or a 2G-class connection), with no button and no cap. The products still to come hold their place inside the grid as skeleton cards, so a batch lands where they were and the footer is never pushed while it is on screen. A failed batch retries after 1, 2 and 4 seconds, then shows "Try again".
- **Back:** the loaded list (up to 300 products, cut on whole pages, 30 minutes) and the scroll position are restored from sessionStorage. The address bar follows the batch being read (`?page=N`, `replaceState`, no new history entries). Only a Back that landed on this page restores; a Back somewhere else in the last 3 seconds does not.
- **Reach and accessibility:** "Skip product list" link, back-to-top button, one screen-reader announcement per batch ("24 more toys loaded."), real `rel="next"` link kept for crawlers and no-JS on the pages that have `?page=N`.
- **Speed work (always on, part 1 of the brief):** cards are memoised and get the same data object every render; product pages are prefetched on touch / hover / focus, not whenever a card is visible; while a classic "Load more" batch loads, its placeholders sit inside the grid (the measured 1.06 layout shift was a batch landing above a visible footer).
- **Brand pages stopped at 20 products** (the "generic" brand has 382, "khilona-junction" 294) and **age / interest pages at 20**. With the flag on they continue on scroll; `GET /brands/:slug` now returns `productCount`. These pages have no `?page=N`, so they get a button (not a link) as the fallback and no URL rewriting: **no SEO behaviour changes**. With the flag off they are exactly as before.
- **Measurement:** `list.impression` (first card of a batch at least half visible for a second, once per batch), `list.click` with the position in the whole listing, `nav.back_restore`. These are sent with the flag off too: the flag-off group is the comparison group.
- **Order is now stable:** listings sorted by price, views or date had no tie-break, so with offset paging a product could appear on two pages and another on none. `catalog.repository.ts` now ends every order with the product id.
- **Reviewed by kj-qa-engineer after commit (fresh context).** One blocker and six smaller findings fixed in `93700183`: Back lost the list on age / interest pages (the section reset itself on mount); a Back elsewhere was taken for a return; the address bar went to the wrong page after a restore; sorting kept `?page=N`; a percentage rollout remounted the cards after first paint; right-click counted as a product click; "Showing 1-12 of 8".
- **Flag off, what differs from before this step:** in-grid placeholders while a batch loads; prefetch on intent; the three list events; the stable order. Nothing else.
- **Not done:** (1) the kj-performance-engineer measurement at 120 and 300 products (CLS, tap latency, extra JS) was started on a local production build and is not in yet; continuous loading must not be switched on before it passes. (2) Collection pages are not continuous: `GET /collections/:slug` has no paging and no total, and a collection is a curated list capped at 60. (3) No Playwright run of "10 batches, Back returns to the same card": the jsdom tests cover the logic, a real browser has not confirmed scroll position. (4) Row virtualisation was not built; it is only needed if the 300-product measurement fails.
- **Tests:** `ProductListingContinuous.test.tsx` (26), `ProductListingLoadMore.test.tsx` (10, classic mode unchanged), `ProductGrid.test.tsx` (6), `plp-snapshot.test.ts` (8), `DiscoveryProductSection.test.tsx` (5).

**B1 performance review (26 Nov 2026): VETO, then fixes; the re-measure is not in yet.**
- kj-performance-engineer measured commit `d2569f52` on a local production build (phone 390x844, 4x CPU, slow 4G; mostly one run each, on a busy laptop, so upper bounds) and **vetoed switching `PLP_CONTINUOUS_SCROLL` on**:

| Measured | Budget | Classic | Continuous |
|---|---|---|---|
| Session CLS, finger-paced scroll | 0.05 | 0.03 / 0.009 | 0.03 to 120 products; **0.498** to 311 |
| CLS on flings / at the end of the list | 0.05 | **0.96**, **1.27** | **0.93 to 1.09** per batch landing |
| Heart tap | 200 ms | **1.9 to 2.7 s** at 143 products | **2.7 to 3.1 s** at 143; **4.1 to 5.2 s** at 311 |
| Product-page prefetches while scrolling | few | 31 in 32 swipes | **112 in 112 swipes** (2.4 MB) |
| Back returns to the same product | yes | n/a | list yes, product **no** (2,479 px off) |
| Extra JavaScript | 15 KB gz | n/a | +5.4 KB (pass) |

- Causes they named, all fixed in `bd34e926` (none re-measured yet): placeholder nodes were reused and pushed down, and the browser's scroll position followed them; the load trigger could not fire once the last product had left the top of the screen (lists stuck at 47 and 80 products); 168 placeholders animated `background-position` (21 fps idle); every card subscribed to the whole wishlist, comparison, signed-in user and three mutations, so one heart tap re-rendered every card (**this was true with the flag off too**: it is a fix for today's listings); "prefetch on touch start" fired on every scroll swipe; un-drawn rows were assumed 362 px tall when real ones are 298 px.
- New rule for cards: a product card uses `hooks/use-card-actions.ts` (one boolean each), never the full `useWishlist()` / `useCompare()`.
- **The veto stands until the re-measure passes.** The flag must stay off in production until then, and so must `HOME_FEED_ENABLED`, which uses the same list.

**B1 performance re-measure (26 Nov 2026, commit `bd34e926`): the veto stays, on narrower grounds.**

| Measured (throttled phone) | Before the fixes | After | |
|---|---|---|---|
| Layout shift while scrolling to 311 products | 0.498 | 0 | pass |
| Batch landing on visible placeholders | moved the shopper 4,100 px | lands in place | pass |
| Fling / jump to the end keeps loading | stuck at 47 and 80 products | loads on | pass |
| Idle main thread | 72 long tasks in 10 s, 21 fps | 0 to 2, about 48 fps | pass |
| Product-page prefetches | 112 in 112 swipes | 0 | pass |
| Back to the tapped product | 2,479 px off | 5 px off | pass |
| Assumed vs real card height (phone) | 362 vs 298 px | 302 vs 298 px | pass |
| Layout shift at load on `/products` | 0.072 once in 3 | **0.0615 every time** | fail |
| Layout shift per landing with the footer on screen | 0.93 | **0.93** | fail |
| Heart tap | 2.7 to 5.2 s | **0.45 to 1.8 s** (handler itself 35 to 67 ms) | fail |

- The engineer also corrected the first report: their harness had a per-frame callback that inflated the first-round tap figures.
- Second round of fixes in `5dbb7a63` (**not re-measured yet**): the filter bar's place is held on `/products` (it loaded late and pushed the list down 86 px; this is a fix for today's page, not behind a flag); the load trigger reaches up only as far as the placeholders, so a shopper at the footer is left alone and gets a visible "Load more products" button (the unlimited trigger loaded 334 products under a shopper sitting at the footer); no new placeholders are added while the end of the list is on screen; cards get `contain: layout style`.
- **Still open:** the remaining tap delay is input delay and paint, with no single cause found. If the third measurement still misses 200 ms at 300 products, the honest options are to cap continuous loading (for example at 200 products, then a button) or to accept a higher number on a throttled low-end phone. That is the owner's call.

**B1 third measurement (26 Nov 2026, build of `3de004c2`): the veto stays, on three specific findings.**

| Measured (throttled phone, 390 px) | Second round | Third | |
|---|---|---|---|
| Layout shift at load on `/products` | 0.0615 every time | 0 | pass |
| Sitting at the footer | 334 products loaded underneath | stays at 24 | pass |
| Scroll back up from the footer resumes loading; flings stop at the footer | - | yes | pass |
| A batch in flight lands while the shopper is deep in the footer | - | **still adds placeholders** (the phone footer is 2,426 px tall, and "at the end" meant "the last line is on screen") | fail |
| Arriving at the footer with nothing in flight | - | **the "Load more products" button stayed hidden** | fail |
| Taps at 312 products | heart 0.45 to 1.8 s | **heart 312 to 488 ms, back-to-top 208 to 240, filter 192 to 416** | fail |
| Placeholder vs card height | 297 vs 298 px (phone) | **297 vs 316.6 px (phone), 434 vs 441 px (desktop)** | fail |

- **The tap delay had one cause, and it was not the list.** The announcement ticker at the top of every page kept animating after it had scrolled away; the browser rebuilt its layers on every frame, and the main thread was busy 2,994 of 3,005 ms with nobody touching the page. With the ticker stopped the engineer measured heart 192 to 216 ms, back-to-top 24 to 72, filter 152 to 224. This affects today's site on every long page, with every flag off.
- **The height gap was my own regression.** The age line added to the card in C1 (`f1aeac24`) made every card about 20 px taller than its placeholder.
- Third round of fixes (commit `b71160fd`; the fourth measurement is recorded below when it is in):
  - The ticker pauses whenever it is off screen (`packages/ui/src/patterns/announcement-bar.tsx`). Not behind a flag.
  - "The end of the list is reached" now means its last line is on screen **or anywhere above it**. A batch landing then replaces its placeholders and adds none. With nothing loading there, the button is visible. Once a batch has landed at the end, nothing loads by itself until the shopper scrolls back up into the products.
  - The placeholder is built from the card's own rows and classes, each holding a blank, so its height follows the card's CSS at every width instead of hand-tuned pixel bars. The card always renders its age / stars row. How many lines a product name takes depends on the card's own width, not the screen's (measured at 18 widths from 320 to 1920 px: three lines in a card narrower than about 240 px, two above; under about 170 px the price wraps as well), so the placeholder asks its own width with a container query. The assumed height of an off-screen card follows the same measurements (half the screen + 122 px in two columns; 425, 390, 428 and 442 px in the wider tiers).

### A5b. Zero-result recovery, and the dead gift tiles
- **Problem:** a zero result offers chips but no "did you mean", no counts, no gift finder; three home tiles 404.
- **Hypothesis:** every zero or error state that leads somewhere buyable recovers part of otherwise lost sessions (measured by `search.recovery_click`).
- **Options:** (a) extend the existing `ZeroResultRecovery` (chosen); (b) silently show popular products (rejected: the dishonest pattern seen on three large stores).
- **Build:** "Kuch nahi mila" state with: did-you-mean, closest categories with counts, Shop by Age, Shop by Budget, trending, links to `/explore/gift-finder` and `/explore/assistant`. Tiles and nav entries for Birthday, Return Gifts and Festivals point at working destinations. Decision D7.
- **Scorecard:** C 🟢 · P 🟢 · U 🟢 icon + text, 44 px targets · F 🟢 server-rendered, no new JS.
- **Acceptance:** Playwright: zero-result page shows all recovery blocks; no home tile returns 404; `honestZero` golden queries still return zero.
- **Files:** `app/(shop)/(listing)/search/page.tsx`, `components/search/SearchResultsParts.tsx`, `components/home/ShopByOccasion.tsx`, `lib/mega-menu-stations.ts`, `lib/mobile-station-nav.ts`.

**A5b as built (26 Nov 2026). The page is not behind a flag; the category counts need `SEARCH_HINGLISH_V2`.**
- A search with no results now shows, in order: the plain statement ("No results for …", "Kuch nahi mila"), "did you mean" and "you might like" when there are any, the shop's biggest categories **with the engine's real product counts**, Shop by age, Shop by budget, Gift Finder and the toy assistant, popular interests, popular searches. A block with no real data is left out. No product is shown as if it matched.
- The counts come from the API: a zero result carries `browseCategories` (one extra engine call, cached 10 minutes; empty on the Postgres fallback, where the block is hidden).
- Every way out is recorded as `search.recovery_click` with the block name and the search id, never the words.
- **Gift links (decision D7, interim):** home tiles "Birthday" and "Return Gifts" pointed at collections that do not exist. They now open `/explore/occasion/birthday-gifts` (206 products) and `/explore/occasion/return-gifts` (59). There is **no festival page**, so "Festivals" opens the Gift Finder until the owner creates one. The menu's "Birthday Gifts" (an empty collection), "Return Gifts" (an ignored filter: the whole catalogue) and "Festive Gifts" (404) got the same fix.
- **Found, not fixed (owner's content):** the collection `/collections/gift-ideas` returns no products, and six other links still point at it (header "Gifts", a home rail, search shortcuts). It needs products added in admin, or a decision to repoint those links.
- **Tests:** `ZeroResultRecovery.test.tsx` (7), `search-browse.spec.ts` (7). Not checked in a real browser.

### A3a. Phonetic, short-word and phrase correction
- **Problem:** sound-based misspellings of short words (`ber`, `tedy`, `remot`) fall between our corrector (4+ letters) and Meilisearch typo tolerance (5+).
- **Hypothesis:** a Hinglish phonetic key plus phrase context corrects them with high precision.
- **Options:** (a) phonetic key index over catalogue vocabulary with frequency, edit distance 1 for 3-4 letter tokens only when the key matches a frequent word, bigram context (chosen); (b) lower Meilisearch typo thresholds (rejected: `lego` matched `legs` last time).
- **Build:** key rules (collapse doubles; aa→a, ee/ii→i, oo/uu→u; ph→f, w→v, z→j, ck→k; drop final h after a consonant; y↔i at word end); bigram table from product names so `tedy ber` becomes `teddy bear`; existing confidence model kept; identifiers, model numbers and brand names never corrected.
- **Scorecard:** C 🟢 · P 🟢 · U 🟢 "Showing results for" kept · F 🟢 in-memory, built with the vocabulary.
- **Acceptance:** `tedy ber` → `teddy bear`; brand and identifier tests; auto-correction precision on the eval not below baseline.
- **Files:** `text/spell-corrector.ts`, new `text/phonetic-key.ts`, `engines/search-vocabulary.service.ts`, tests.

**A3a as built (26 Nov 2026), behind `SEARCH_HINGLISH_V2`; with the flag off the corrector is exactly the earlier one (tested).**
- New `text/phonetic-key.ts`: how a word sounds to someone typing English or Hinglish (tedy / teddy, ber / bear, gadi / gaadi, banduk / bandook, kar / car). It is coarse on purpose and is never enough on its own to change a word.
- The corrector now (a) applies a correction when only the doubling of a letter differs ("tedy"); (b) can correct three-letter words, only to a word one edit away that sounds the same and that at least two products use, and on its own only as "Did you mean"; (c) reads words with their neighbours: a candidate that makes a phrase product names really contain ("teddy bear", "toy car", "soft toy") wins and is applied; (d) among equally close candidates prefers the one that sounds the same ("blok" is block, not book).
- A query in which no word is a catalogue word is recovered through its correction, so the page says "Showing results for magnetic tiles" instead of silently showing magnetic toys.
- **Never changed (tests):** real short words (pen, led, uno, kit), brand names carried or not (lego, nerf, barbie, hot wheels), model numbers and scales, a short word still being typed in the dropdown. A four-letter word one edit from another word stays a question (cart, kite).
- **Measured (golden eval, snapshot):** 116 of 116 (112 before); zero-result rate 0%; auto-correction precision 100% of 9; no regression. **This set is now saturated and was written by the same person as the code**, so a blind holdout of 60 fresh queries is being run by kj-search-engineer; its failures become new golden queries.
- **Also fixed here, from the A4 review:** "cars 500" was read as "ca" under ₹500 (the "rs" inside "cars"); "teen saal" as teenager; "drone 4k camera" as ₹4,000; "puzzle 10+ pieces" as age 10+; a festival next to a product word ("christmas tree") lost the festival, and a festival typed alone returned the whole shop as gift ideas.
- **Not done:** learned corrections from search logs (A3b needs storage: ask first); the faithful production-data run of the eval (needs the owner's go-ahead each time).

### C1. The card decides the purchase
- **Problem:** cards lack age and delivery, show ratings with any review count, and two labels are not backed by data.
- **Hypothesis:** age and delivery on the card remove the two top gift-buyer doubts before the click, lifting list-to-product-page CTR and add-to-cart.
- **Options:** (a) fix the adapter and render existing fields (chosen); (b) a new card (rejected: the current card was redesigned recently).
- **Build:** age badge ("3-5 yrs"), dispatch/delivery line passed through the adapter, rating only above a minimum review count, 2-line title clamp, equal heights, mobile title not below 12 px, "Bestseller" only when backed by sales data, "Trending near you" reworded, `sizes` corrected for 5-column rails, skeletons matching per layout (search 3-column, list view). Only `mp-*` tokens. Visual QA loop with a fresh screenshot-only critique.
- **Scorecard:** C 🟢 · P 🟢 · U 🟢 · F 🟡 slightly taller cards; mitigation: fixed line heights so CLS stays 0, checked at 360 px.
- **Acceptance:** before/after screenshots at 390 and 1440 in `docs/plans/screens/`; jsdom tests for each field rule; CLS ≤ 0.05.
- **Files:** `components/products/card/*`, `lib/product-view/adapters.ts`, `lib/image-utils.ts`, `components/cx/PersonalizedHomeRails.tsx`.

**C1 as built (26 Nov 2026). Not behind a flag. Not seen in a browser yet.**
- **"Bestseller" was on every featured product** (whole rows of it on a category page): the card treated a merchandiser's "featured" pick as a sales fact. It is shown only when sales say so. Same fix in the search dropdown.
- Stars are shown once a product has at least three reviews (`MIN_REVIEWS_FOR_RATING`); the product page still shows every review.
- The line under the title says who the toy is for ("Ages 3–5") when there are no stars to show; before, it repeated the category. One line either way, so the card height is unchanged.
- "Trending near you" and "New arrivals for you" were not based on place or person: "Trending now", "New arrivals".
- **Not done from the brief:** a delivery line (no product carries a real dispatch date, and the card already says only "In stock"); the two-line title clamp and equal heights were already in place.
- **Tests:** `card-rules.test.ts` (6).

### A10 / B2. Search results page
- **Build:** the B1 grid on `/search` (page stays `noindex`, real `?page=N` links kept); removable intent chips ("Age 5 years ✕", "Under ₹500 ✕"); sticky filter/sort bar on mobile; interpretation line for typo, Hinglish and Hindi; click tracker reads the growing list; client batches never log a new search (M1).
- **Options:** (a) client batches through the existing search API with the same `searchId` (chosen); (b) keep numbered pages (rejected: the owner's brief).
- **Scorecard:** C 🟢 · P 🟢 · U 🟢 · F 🟡 full-skeleton flash on every filter change today; mitigation: keep previous results visible during the transition.
- **Acceptance:** Playwright: `गाड़ी` returns cars with the interpretation line; chips remove and re-run; axe passes.
- **Files:** `app/(shop)/(listing)/search/page.tsx`, `components/search/*`, `lib/search/search-url.ts`.

### A8. Autocomplete upgrade
- **Build:** first fix the empty-state items that sit in a listbox without option roles, and the tap targets under 44 px. Then: bold only the predicted part, one "in Category" row, product rows with thumbnail, price, MRP and % off, a "Search for '…'" row, deletable recents and trending when empty, prefetch of the highlighted product page, desktop and mobile sharing one input and one panel body, and a placeholder that names toys we actually stock. At most 8 rows at 390 px.
- **Options:** (a) extend the shared hook and merge the duplicated markup (chosen); (b) rebuild the overlay (rejected).
- **Scorecard:** C 🟢 · P 🟢 dropdown goes straight to a product · U 🟢 · F 🟡 prefetch cost; mitigation: only the highlighted row, never on Save-Data or 2g; server P95 ≤ 150 ms; never fires on 1 character.
- **Acceptance:** typing `tedy` shows teddy suggestions; 20 characters typed fast with no dropped keystroke; combobox ARIA kept; axe passes.
- **Files:** `hooks/use-search-suggestions.ts`, `components/layout/HeaderSearchInline.tsx`, `components/search/overlay/*`, `lib/search/*`, `engines/search-autocomplete.service.ts`.

**A8 as built (26 Nov 2026). The search-box defaults are not behind a flag; catalogue completions need `SEARCH_HINGLISH_V2`.**
- **The empty search screen offered what the shop does not have.** Default trending searches were LEGO, Hot Wheels, Barbie, Funko Pop; "popular brands" were five brands that are not stocked (their pages 404); three of four "passions" led to pages that do not exist and the fourth to an empty collection; the placeholder named LEGO, Hot Wheels and Funko. Every default now leads somewhere real, and `lib/__tests__/search-constants.test.ts` checks the lists against the catalogue snapshot.
- The empty screen is a proper listbox (each choice an option in a named group), every choice is at least 44 px tall, Delete forgets the highlighted recent search.
- Phone: at most eight rows (typed, one "in Category", up to two more searches or a brand, three products, "see all"). Desktop unchanged.
- The highlighted product is fetched ahead (never on Save-Data or 2G).
- Completions from the catalogue: the log of past searches is nearly empty, so the dropdown also completes from two-word product names several products share ("ted" gives "teddy bear"), leaving out joining words, fragments and loose neighbours.
- The golden query `tedy` (dropdown shows teddy suggestions) passes since A3a.
- **Not done:** "Clear all" recent searches is still pointer-only; no keystroke-latency measurement in a browser; the wider menus still name brands that are not stocked (header "Gifts", mega-menu brand links): outside this step, listed for the owner.

**A10 / B2 as built (26 Nov 2026), behind `PLP_CONTINUOUS_SCROLL`.**
- With the flag on, search results load continuously through the same list component as the listings (Back restore, `/search?q=…&page=N` in the address bar, real next-page link; search pages stay noindex). Later batches re-send what was typed with the same filters and sort; the API logs a search only for its first page, so they are never new searches.
- A click is reported once with its position in the whole result list and the search id, for products from any batch (before, only first-page products were tracked).
- With the flag off: one page of results and numbered pagination, as before.
- "We read this as: Under ₹500 · Age 5 years. Search 'doll' without these": one tap undoes the reading.
- **Fixed on the way (flag-off path, deliberately):** page 2 of a partial-match search was empty when the Hinglish pipeline was off.
- **Not done:** removing one reading at a time (the API cannot ignore a single one); sticky filter bar on phones.

### B3. Home "Aapke liye" feed
- **Problem:** home ends at testimonials; a browsing shopper has nowhere to go.
- **Hypothesis:** an endless, relevant grid after the existing sections raises products seen per session and home-to-product-page clicks without touching home LCP.
- **Options for the API:** (a) `GET /v1/feed/home?cursor=&limit=24` that builds one ranked id list per segment and serves slices (chosen: stable order, one hydrate query per page); (b) page through existing recommendation blocks (rejected: 24-item cap, no paging, one impression row written per product per fetch).
- **Build (API commit):** opaque validated cursor (version, seed, position); blend weights in config (affinity about 40%, trending 25%, new 15%, deals 10%, exploration 10%); diversity (at most 2 in a row from one subcategory, 3 per 12 from one category), in-stock first; products already in the rails above are demoted server-side, so no ids travel in the URL; card fields only; in-process cache in front of Redis; all params clamped. **Build (UI commit):** client-only, starts loading one screen early, the B1 grid at 2 / 4-5 columns, discovery tiles every 12-16 products in exactly one card slot (Shop by Age, budget, seasonal occasion, recently viewed, category), warm end card "Aapne sab dekh liya!", then the footer; impressions, clicks with position and add-to-cart tagged `home_feed`.
- **Risks:** Redis was measured at about 240 ms from the API in September, so a Redis-only cache would break the 120 ms budget: hence the in-process layer. Personalisation consent defaults to on and the banner never sets it: decision D6. "Just for you" is only claimed when the affinity slice is actually personal; otherwise the heading is "Popular toys".
- **Scorecard:** C 🟢 · P 🟡 could distract from the sections above; mitigation: placed last, trust and age/budget tiles inside it, guardrail on checkout start · U 🟡 footer reach; mitigation: skip link, back-to-top, finite catalogue · F 🟡 mitigated by client-only mount, exact-shape skeletons, `EXPLAIN ANALYZE` on every new query.
- **Acceptance:** cursor stability, de-dupe and diversity unit tests; feed P95 ≤ 120 ms; home LCP and CLS unchanged with the flag on; Playwright loads 5 batches and reaches the footer.
- **Files:** new `apps/api/src/modules/cx/feed/*`, `cx.controller.ts`, `cx.module.ts`, `packages/types`, new `apps/web/components/home/feed/*`, `app/(shop)/page.tsx`, `lib/api.ts`.

**B3 as built (26 Nov 2026), behind `HOME_FEED_ENABLED`. API `9dcd75d2`, storefront `5129ecbb`. Not seen in a browser; latency not measured.**
- `GET /v1/feed/home?cursor=&limit=24[&personal=1]`: one ranked list of every visible product, served in pages. Popular 25%, new 15%, discounted 10%, a shuffled tail 10%, and 40% for what the shopper has been viewing (those places go to "popular" for everyone else). A product appears once; out-of-stock last; at most two in a row and three in twelve from one category; the first eight of popular / new / deals (what the rails show) come later, not first.
- The order is fixed for a day (IST), so the cursor is a version, the day and a position: nothing about the shopper. Malformed cursor: 400. Limit clamped to 1-48.
- **Personalisation (decision D6):** only when the storefront sends `personal=1`, which it does only with the banner's "marketing" consent, and only if the shopper viewed a category at least twice. The response says `personalised`; the heading is "Aapke liye" only then, otherwise "Popular toys". The shopper's id comes from the session or guest header. If the viewing history cannot be read, the shared feed is served.
- Held in process (pools 5 minutes, ranked lists, one minute of shared pages); Redis is not in the path. Shared feed: `public, max-age=60`; a personal request: `private, no-store`. Core catalogue tables only; **no migration**.
- Storefront: last section of the home page; with the flag off there is no markup, request or observer; nothing is fetched until the shopper is within a screen of it. It is the shared list component, so it inherits continuous loading, placeholders and Back.
- **Not done:** discovery tiles inside the grid; add-to-cart tagged `home_feed`; the 120 ms budget measured against a real database; a Playwright run.
- **Tests:** `home-feed.spec.ts` (24, on the real catalogue snapshot), `home-feed-service.spec.ts` (21), web `home-feed.test.ts` (12), `HomeFeed.test.tsx` (12).

### A9. Voice search
- **Build:** mic button in both inputs, hidden unless `SpeechRecognition` exists; `hi-IN` first, `en-IN` option; dynamically imported listening sheet with live transcript ("Boliye, kya dhoondh rahe hain?"); transcript goes through the normal pipeline; we never record or upload audio ourselves.
- **Options:** (a) the browser's Web Speech API (chosen: free, no audio handled by us); (b) a paid speech API (rejected: cost, and audio would pass through our servers).
- **Needs owner approval (D5):** `Permissions-Policy` must change from `microphone=()` to `microphone=(self)`, and in Chrome the browser itself sends audio to Google for recognition, which the sheet will say in one line.
- **Scorecard:** C 🟢 persona 2 · P 🟢 · U 🟢 · F 🟢 sheet loaded on demand, 0 KB until tapped.
- **Acceptance:** button hidden when unsupported (Playwright); a Hindi transcript returns results (A2); focus and screen-reader announcements correct.
- **Files:** new `components/search/voice/*`, `HeaderSearchInline.tsx`, `overlay/SearchInput.tsx`, `next.config.ts`.

**A9 as built (26 Nov 2026). Not behind a flag. Not tested with a real microphone.**
- A microphone in both search boxes, not rendered at all where the browser has no speech recognition. Tapping it opens a sheet ("Boliye, kya dhoondh rahe hain?") that shows the words as they are heard; the finished phrase goes through the ordinary search.
- Hindi first, English one tap away; one phrase per listen; at most 100 characters.
- The browser's own recogniser does the listening. We never record, store or upload audio; the sheet says in one line that in Chrome the audio goes to Google.
- The sheet is loaded only when the mic is tapped; no microphone prompt before that.
- `Permissions-Policy` changed from `microphone=()` to `microphone=(self)` (decision D5, approved).
- **Tests:** `voice-search.test.tsx` (11) with a stand-in recogniser.

### A11b, A3b, A7, A6, X1 (later steps; each gets its full brief and scorecard in the decision log before work starts)
- **A11b Analytics loop:** zero-result rate, reformulation, CTR@5, search-to-cart/order, P50/P95 in the existing admin search dashboard; weekly "top zero-result queries" BullMQ job.
  - **As built (26 Nov 2026, `a94b7914`).** The admin search report already had zero-result rate, click-through, add-to-cart, purchase and P50/P95. Added, with **no migration**: "Clicked in the first 5" (of searches with results, the share with a click on one of the first five) and "Searched again within 60 s" (the share followed in the same visit by a different search within a minute, with no result opened; lower is better).
  - Both are counted over searches the shopper's browser reported seeing (`search.viewed`), because clicks (`list.click`) come from the same pipeline. Counting every row of `search_logs` would have included a month of searches from before that pipeline existed, none of which could show a click. The report shows the sample size beside the two numbers; an unknown rate is a dash, never 0%.
  - A filter or sort change is the same words, so it is not a reformulation. Both timestamps are the browser's clock. A search counts once per visit however often its page is shown.
  - Limits: nothing before the release of 26 Nov is in these two numbers; clicks from page 2 onward of classic pagination carry no search id; a visitor who blocks first-party events is not counted at all.
  - Verified: the arithmetic with the repository mocked, and the SQL itself on an in-memory Postgres (`apps/api/test/search-quality.spec.ts`, the SQL layer is opt-in via `PGLITE_MODULE`). **Not verified against production data or in the admin in a browser.**
  - **Not built: the weekly "top zero-result queries" job.** The report lists them live. A weekly send needs the owner to choose the channel and recipients (the alert channels already used for analytics alerts would be the natural route).
- **A3b Learned rewrites:** query A (zero or no click) then B within 60 s with a click or add-to-cart becomes a candidate; shown in the admin synonyms screen; auto-apply only after 5 distinct sessions agree, never to a zero-result target. **Needs storage: I will ask before any migration.**
- **A7 Ranking that learns:** time-decayed search-to-purchase signal into `popularityScore` at index time; per-query click boosts with Bayesian smoothing for queries with 20+ searches; soft boost from recently viewed categories and age band (no PII). Needs weeks of M1 data; needs a reindex.
- **A6 Hybrid search:** upgrade plan to Meilisearch 1.13+, multilingual embedder options and cost per 1k products and per 1k queries, eval at `semanticRatio` 0.2 / 0.35 / 0.5; recommend shipping only if success@5 improves by 5 points without hurting exact matches. **Ask before upgrading.**
- **A5c LLM rewrite:** zero-result queries only, 800 ms timeout, existing `modules/ai` client, Redis cache, logged for approval. Built behind `SEARCH_LLM_REWRITE=off`. **Ask before enabling.**
- **X1 Quick add:** on cards for products without variants only, behind its own flag, measured on add-to-cart and returns. **Owner decision.**

---

## 7. Performance budgets (kj-performance-engineer has veto)

| Metric (mobile, 4G throttle, 4x CPU) | Budget |
|---|---|
| LCP, home and listing | ≤ 2.5 s |
| CLS | ≤ 0.05 |
| INP after scrolling 300 products | ≤ 200 ms |
| Extra JS for all these features | ≤ 15 KB gzipped |
| Search API P95 / Autocomplete P95 / Feed API P95 | ≤ 300 ms / ≤ 150 ms / ≤ 120 ms |

**Honest starting point:** the baseline in section 1.3 is already outside the LCP, scroll-CLS and INP budgets. For the surfaces this project changes (listings, search, the new feed, the dropdown) the budgets above are the bar. For home LCP, which these features do not touch, the rule is "no worse than baseline" unless the owner widens the scope (D9).

Every step records a throttled-phone measurement before and after in the decision log. Method: Playwright with Chrome and CDP throttling (local Lighthouse is broken on this machine), A/B on the same connection, interleaved.

---

## 8. Test plan

- **API (Vitest):** normalise/tokenise with Devanagari; transliteration and dictionary; phonetic corrector (including never correcting brands or identifiers); Hinglish intent; cascade order; feed cursor stability, de-dupe, diversity; input validation and clamping on every new parameter.
- **Golden eval:** before/after table per step and in the final report.
- **Web (Vitest + jsdom):** unlimited loading, de-dupe, error + backoff, Back-restore, URL `page` sync, snapshot cap and quota error, event batching.
- **Playwright (mobile + desktop):** `tedy` suggestions; `गाड़ी` returns cars; zero-result recovery; a listing scrolls 10 batches with no tap; Back returns to the same product; home feed loads 5 batches; footer reachable; voice button hidden when unsupported; axe spec; visual snapshots updated on purpose.
- **Build gates:** `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`. Known unrelated failures are listed, not hidden: `auth-transport.spec.ts` (2 tests), and the local web build fails at `/feed/google-merchant.xml` without a running API.
- **Final adversarial review:** a fresh agent reviews the whole diff against this file.

---

## 9. Production steps (for the owner; nothing here is done by me)

1. Deploy the API first, then the storefront (the storefront tolerates the old API).
2. Set flags on the API service and worker; leave every flag `off`. Confirm `/v1/health` shows the new commit.
3. Search settings re-apply happens at API boot (`configureAllIndexes`). A full reindex through the existing zero-downtime `rebuildProducts` is needed only when the index document changes (A7), not for A2-A5.
4. Turn on in this order, each at 10%, then 50%, then 100%: `SEARCH_HINGLISH_V2`, `PLP_CONTINUOUS_SCROLL`, `HOME_FEED_ENABLED`. `SEARCH_LLM_REWRITE` and `SEARCH_HYBRID` stay off.
5. **The switches (all on the Railway API service; the storefront reads them from the API within about a minute, no rebuild).** Each takes `off`, `on`, or a whole number 1-99 = that percentage of visitors. Unset = off in production. A typo means off.

| Variable | What it turns on | State today | Before switching it on |
|---|---|---|---|
| `SEARCH_HINGLISH_V2` | Hindi script, Hinglish intent, the recall cascade, sound-alike spelling correction, catalogue completions, category counts on the zero-result page | unset (off) | Nothing blocks it. Start at `10`. Watch zero-result rate and search click-through against the baseline SQL. |
| `PLP_CONTINUOUS_SCROLL` | Continuous loading on listings, brand and age pages, and search results | unset (off) | **Do not switch on yet.** The performance engineer's veto stands until the re-measure passes (section B1). |
| `HOME_FEED_ENABLED` | The endless feed at the end of the home page | unset (off) | Same veto: it uses the same list. Also not yet seen in a browser against the real API. |
| `SEARCH_LLM_REWRITE`, `SEARCH_HYBRID` | Not built | leave unset | Each needs your decision first. |

6. **To switch something off in a hurry:** set the variable to `off` (or delete it) and restart the API service. Shoppers get the old behaviour within about a minute.
7. **What changed for everyone at this release, with every flag off** (so that nothing here is a surprise): the search box's default suggestions and placeholder; the zero-result page; the Birthday / Return Gifts / Festivals links; product cards no longer re-render together on a heart tap, and prefetch a product page only on mouse hover or keyboard focus; while a "Load more" batch loads its placeholders sit inside the grid; listings have a stable order for products with equal sort keys; page 2 of a partial-match search is no longer empty; the query word cap is 16; first-party list and search events are recorded (ids and positions only); `GET /v1/feed/home` and `productCount` on `GET /v1/brands/:slug` exist. At API start the search index settings are re-applied as usual (the returned fields now include the sort fields); no reindex and no migration.

---

## 10. Decisions needed from the owner

**26 Nov 2026: the owner approved the recommended defaults for D1-D9.** Still open by design: D2 (the owner runs the baseline SQL), D7 (where the gift tiles lead), D8 (asked again at each step), and the go-ahead for each faithful (b) eval run under D1.

| # | Decision | Recommendation |
|---|---|---|
| D1 | Where the golden eval runs. Docker is not installed here. (a) Local Meilisearch binary seeded from the public catalogue API: no production contact, but no keywords or hidden keywords, so recall is under-reported. (b) The October method: read-only production DB session plus a `kjeval_` index on the production Meilisearch: faithful, touches production infrastructure. (c) You install Docker Desktop. | (a) for day-to-day work, plus one approved (b) run before and after for the true numbers |
| D2 | Run the baseline SQL on production and send the results | Yes, before M1 ships |
| D3 | Listing batch size: keep the current server page sizes (40 on categories) or move to 24 everywhere | Keep: moving changes what each `?page=N` contains, which is an SEO change |
| D4 | Audience words (`ladki`, `beta`…): strip them and treat as gift intent now; add real audience tags to products later | Strip now; tagging is a catalogue decision and may need a migration |
| D5 | Voice: allow `microphone=(self)` in the storefront's Permissions-Policy; accept that Chrome sends audio to Google | Yes, with one line of disclosure in the listening sheet |
| D6 | Consent: first-party session events without marketing consent; personalised feed slice only with consent | Session id only without consent; personal slice only with consent, otherwise popular toys |
| D7 | Where Birthday, Return Gifts and Festivals tiles should lead | Rule-based collections if you want landing pages; otherwise intent searches |
| D9 | Home LCP measured at 13.5 s on a throttled phone (hero image; upper bound). Fix it inside this project, or keep this project to "no worse" and handle it in the separate performance work | Keep it separate; this project fixes listing and search CLS and INP, which it directly touches |
| D8 | Later, each asked again at its step: Meilisearch upgrade (A6), LLM rewrite (A5c), storage for learned rewrites (A3b), quick add (X1) | Decide at the step |

---

## 11. Risks

- **Small traffic.** Order-level effects will not be statistically solid for weeks. We report volume metrics first and say which results are early signals.
- **Production search facts:** the Meilisearch version is **1.9.0** (measured 26 Nov by the faithful eval run; the brief said 1.11; `frequency` needs 1.9+, so A5a works on it, and hybrid search in A6 would need a larger upgrade than planned: 1.9 to 1.13+). Still unverified: whether any CDN caches `/v1/search` (which would hide searches from analytics); checked in M1.
- **Hinglish share is an assumption** until M1 and A2 let us measure it.
- **Return-gift stock is thin** (1 product under ₹100). Search can be honest about it but cannot fix assortment.
- **Shared worktree hazards.** The main checkout is 29 commits behind and has about 99 unrelated uncommitted changes, so all work happens in this worktree.

---

## 12. Decision log

| Date | Decision | Why | Evidence |
|---|---|---|---|
| 25 Nov | Branch cut from deployed `origin/main` in its own worktree, not in the main checkout | Main checkout is stale and dirty | `git rev-list` 0/29, 99 changed paths |
| 25 Nov | Search failures reproduced on local code, not on live `/v1/search` | Every live search writes production analytics; no skip flag exists | `search.service.ts:96,105`; local run of the text pipeline |
| 25 Nov | Team created as six read-only agents; web-research tools added for the researcher, analyst and designer | Competitor and published-research evidence needs read-only web access | `.claude/agents/kj-team/` |
| 25 Nov | M1 added as step 2 | The north star has no denominator today; endless scroll on search would inflate search counts | kj-conversion-analyst report |
| 25 Nov | Audience boost deferred; strip-only for now | No product carries an audience field | `product-document.builder.ts:28-66` |
| 25 Nov | Batch size kept equal to server page size | Avoids an SEO change | `CategoryPageView.tsx:24`, `products/page.tsx:16` |
| 26 Nov | B1 split in two: layout-shift and prefetch fixes first, cap removal second | Baseline misses scroll CLS (0.43 home, 1.06 listing) and INP (1.2 s taps); performance engineer's veto condition | kj-performance-engineer baseline, `docs/plans/screens/baseline/` |
| 25 Nov | Feed excludes rail products by server-side demotion, not an `exclude` URL parameter | Keeps responses cacheable and ids out of URLs | design review |
| 26 Nov | Owner approved the plan with the recommended defaults for D1-D9 | Owner's decision | owner's message, 26 Nov |
| 26 Nov | A1: eval runs on a committed snapshot of the public catalogue and a local, throwaway Meilisearch 1.11.3 (D1 option a) | No Docker and no local database; nothing hosted is touched and no eval query is logged | binary `meilisearch-windows-amd64.exe` from the official v1.11.3 GitHub release, 116,845,568 bytes, sha256 `2b143908…e96f36`, kept in `~/.cache/kj-search-eval/`, not in the repository |
| 26 Nov | A1: snapshot stored gzipped, with a readable `.meta.json` beside it | Pins the catalogue so a baseline diff compares code, not two catalogues; 86 KB; public fields only (a test enforces the field list) | `apps/api/test/search/catalogue-snapshot.meta.json` |
| 26 Nov | A1: new evaluator under `scripts/search/golden/` instead of editing `relevance-eval.ts` | The October harness needs a database for every service and cannot be run or re-verified here; the new one shares the real pipeline and adds a database mode for the owner-approved faithful run | `eval-harness.ts` |
| 26 Nov | A1: a broad gift, age or budget query must return a real range (`minTotal`), and every one of the first five results must respect a stated price or age | `500 ke andar gift` returned only the 8 products with "Gift" in the name out of 302 under Rs 500 and would otherwise have counted as a pass; one cheap product among five is not an honest answer to "under 500" | kj-search-engineer review; `golden-score.ts` |
| 26 Nov | A1: the gate also fails on a missing baseline, on a query added, removed or renamed, and on a worse headline metric; re-saving over a regression needs an explicit flag | QA showed a deleted or renamed regressed query, and a missing baseline, both exited 0 | kj-qa-engineer review; `test/search-golden-gate.spec.ts` |
| 26 Nov | A1 review: 8 step labels corrected; `frequency` assumption for A5a confirmed | Fresh-context review | kj-search-engineer report (strategy totals in section 6, A5a) |
| 26 Nov | Owner said to run the faithful baseline and continue through all phases | Owner's decision | owner's message, 26 Nov; faithful baseline 70 of 110, production Meilisearch 1.9.0 |
| 26 Nov | Build order: A2 built before M1 (release order unchanged: M1 ships with or before any behaviour change) | M1's API research was interrupted by a session restart; A2 touches different files and was ready | M1 research is now recorded in section 6 |
| 26 Nov | A2: normaliser fix is unconditional; only the Hindi-to-Latin rewrite is behind the flag | With the flag off a Hindi query still returns nothing (as today) but is logged intact, which the baseline needs | `search-normalize.ts`; test "with the pipeline off" |
| 26 Nov | A2: a transliterated word may be suggested a correction, never auto-corrected; not-stocked things keep their real name | Review found घड़ी (watch) shown as cars and पानी corrected to "pagani" | kj-search-engineer A2 review; golden query `hi-ghadi-not-car` |
| 26 Nov | A2: the API picks the rollout variant from the guest id header and marks search answers `private` during a percentage stage, instead of an explicit variant parameter from the storefront | One decision point, no flag plumbing in the storefront for this flag, and it closes the shared-cache mix both reviewers raised | `search.controller.ts` `searchCacheControl`; `search/page.tsx` forwards the guest id |
| 26 Nov | Flags default on only for `NODE_ENV` development or test | QA: an unset `NODE_ENV` switched features on; fail closed | `feature-flags.ts`; test "defaults to on in development and test" |
| 26 Nov | A5a: recovery drops unknown words and bare numbers before using the engine's `frequency` strategy | `frequency` keeps rare words: `stem toys 8+` kept "8" and lost "stem" | golden eval run during A5a; `informativeText` |
| 26 Nov | Auto-correction precision is judged by where the correction led (a relevant product in the first five), not by exact spelling | `tedy ber` shown as "teddy ber" with teddy bears on screen is a right correction that A3a will finish; the exact-spelling check stays in the query's pass rule | `golden-score.ts` `autoCorrectionRight`; unit test |
| 26 Nov | M1: `search_analytics_daily` keeps the search module's writer; the event processor's duplicate is removed | The module's writer lower-cases and is the one trending is built from | `event-processor.service.ts`; test "the daily search table has one writer" |
| 26 Nov | M1: `searchId` instead of query text in every storefront event; the per-tab visit id lives in sessionStorage, not a cookie | Brief: no personal data in analytics payloads; the server cannot read a per-tab id, so the client ties the search to the visit | `first-party.ts` allow-list; `SearchViewBeacon` |
| 26 Nov | M1: the events endpoint ignores a user id sent in the body | A public endpoint must not let a caller file events under someone else's account | `analytics.controller.ts`; test "never files an event under an account named in the request body" |
| 26 Nov | Found and fixed in M1: emails pasted into search were stored | The "@" was stripped before the check | `search-analytics.service.ts`, `search.service.ts`; test "never logs a phone number, an email or an order number" |
| 26 Nov | A5a was committed before its fresh-context review, and M1 has not had one yet | Three session restarts in one day; committing after green tests and the eval gate kept work from being lost. Both are owed a review before release | this log |
| 26 Nov | A5a + M1 reviewed by kj-qa-engineer after commit; six findings fixed in a follow-up commit | Fresh-context review | below |
| 26 Nov | M1: the storefront sends no idempotency key | The API's key check reads `analytics_event_idempotency`, which has never been created in production (`database/tests/schema-drift.test.ts`), so every batch would have failed and every event been lost. Not confirmed on production (no access); the fix does not depend on it | `first-party.ts`; test "sends exactly what the API accepts" |
| 26 Nov | M1: the phone-number check judges the digits of each number-like run, in either script, on the text as typed and as normalised | QA showed `98765-43210`, `+91-98765-43210`, `9911475599 order` and Hindi digits were still logged, some with the guest id | `isSensitiveQuery`; tests "sensitive text never reaches a log" |
| 26 Nov | M1: discovery events are cut down to an allow-list on the server too, each text property in one shape (a known surface or kind, a slug, a UUID) | The endpoint is public and stored whatever it was sent; the storefront's own check accepted any one-word text | `analytics/discovery-events.ts`; `first-party.ts` |
| 26 Nov | M1: a failed send is retried once only when the request never left; a server error is not retried | A request that never reached the server cannot have stored anything; a 5xx may have stored part of the batch and there is no de-duplication | `first-party.ts`; two tests |
| 26 Nov | A5a: an answer chosen by the age or budget alone says so ("We couldn't find … Showing toys that fit: Under ₹300") | QA: `remot contrl helicoptr under 300` showed 85 unrelated toys under "these match some of your words" | response `relaxedBy`; `SearchNotices` |
| 26 Nov | The adult-content block matches stems (`sextoy`, `sexdoll`, `porno`), and "adults" is not searched as a word | QA: `sextoy doll` recovered 55 dolls; `gun for adults` returned UNO because names say "for Kids & Adults" | `curated-synonyms.ts`, `hinglish-intent.ts`; tests |
| 26 Nov | Metric SQL: an order is credited to one visit; a search viewed again on Back counts once | QA: a guest with several tabs would have counted one order several times | `search-and-endless-feed-metrics.sql`; `SearchViewBeacon` |
| 26 Nov | Found, not fixed: the mobile app sends idempotency keys to the same endpoint, so its events very likely fail in production today (assumption: not checked on production) | Outside this project; reported for the owner | `apps/mobile/src/core/analytics/analytics.ts`; schema-drift list |
| 26 Nov | Found, not fixed (outside this step): public `GET /v1/products` ignores its `subcategory` parameter and returns the whole category; `GET /v1/categories/:slug?subcategory=` filters correctly | Seen while taking the snapshot; the storefront uses the category endpoint, so shoppers are not affected | `snapshot-fetch.ts` comment; 56 of 57 subcategory calls returned the full category (the 57th is its category's only subcategory, so it cannot be told apart) |
| 26 Nov | B1 built by extending the existing listing component and hook, not as a new `infinite/*` folder | One implementation to keep correct; the existing 10 classic-mode tests kept passing unchanged throughout | commit `d2569f52` |
| 26 Nov | B1: brand and age / interest pages continue on scroll only with the flag on, with a button (not a `?page` link) as fallback | Those pages have no `?page=N`; adding one is an SEO change and is on the stop-and-ask list | `paged={false}`; tests "a page with no ?page=N of its own" |
| 26 Nov | B1: collections left as they are | The API has no paging or total for a collection, and the list is curated and capped | reported to the owner |
| 26 Nov | B1: list events are sent with the flag off too | The flag-off visitors are the comparison group for products seen and list click-through | `use-list-tracking.ts` |
| 26 Nov | Listing order gets a tie-break on product id | QA: equal sort keys with offset paging can show one product twice and hide another; continuous loading makes that visible | `catalog.repository.ts` |
| 26 Nov | B1 reviewed by kj-qa-engineer after commit: 1 blocker, 6 should-fix, all fixed with tests | Fresh-context review | commit `93700183` |
| 26 Nov | A4 reviewed by kj-qa-engineer: four misreadings fixed ("cars 500", "teen saal", "4k", "10+ pieces"); festival words are the occasion only when a present is asked for | The review ran real queries; "cars 500" lost its product word and gained a filter nobody asked for | commit `f3aef6c6` |
| 26 Nov | D7 interim: Birthday and Return Gifts open the existing occasion pages; Festivals opens the Gift Finder | Three home tiles and three menu links led to a 404, an empty collection or the whole catalogue; the occasion pages exist and have products; no festival page exists | commit `b702b078`; owner to confirm or create a festival page |
| 26 Nov | A5b: categories on the zero-result page carry the engine's real counts, or the block is hidden | No guessed numbers; the Postgres fallback has no counts | `browseCategories`; `search-browse.spec.ts` |
| 26 Nov | A3a: a three-letter sound-alike is offered, not applied, unless product names contain the phrase it makes | "ber" could be several words; "teddy ber" could not | `search-phonetic.spec.ts` |
| 26 Nov | A3a: the "doubled letter" rule needs one letter more or fewer; "baal" / "ball" is a different letter and stays a question | Found by probing the corrector with words outside the golden set | same |
| 26 Nov | The golden set (116/116) is saturated: a blind 60-query holdout is run by kj-search-engineer before A3a is called done | The lead wrote both the code and the set | holdout scratch folder, results pending |
| 26 Nov | Shell heredocs in this environment mangle backslashes and quotes; patch scripts are written with the Write tool and then run | Two scripts were silently altered; nothing wrong was written, the scripts refused to apply | scratchpad `*-patch.cjs` |
| 26 Nov | Blind holdout of 60 fresh queries by kj-search-engineer: 54 passed; 6 failures and 1 unsafe auto-correction fixed and added to the golden set (now 125) | The set scored 116/116 but the lead wrote both it and the code | commit `d226bdbd`; scratch `holdout/` |
| 26 Nov | Query word cap raised from 10 to 16 (always on) | A spoken sentence of 11 words lost its last word, which was the budget | `search-normalize.ts`; golden `hold-long-sentence-budget-last` |
| 26 Nov | English relation words are relations only in context | "son goku" lost "son" and became gift ideas | `hinglish-intent.ts`; golden `hold-son-goku` |
| 26 Nov | A one-edit correction to a rare word that does not sound alike is offered, not applied | "paani" was shown as a Pagani car | `spell-corrector.ts` RARE_WEIGHT |
| 26 Nov | kj-performance-engineer vetoed `PLP_CONTINUOUS_SCROLL`; six causes fixed; re-measure requested | CLS up to 1.09, heart tap up to 5.2 s, list could stall, Back off by 2,479 px | section B1 performance review; commit `bd34e926` |
| 26 Nov | Product cards subscribe to one boolean for wishlist and compare | One tap re-rendered every card; true before this project too | `use-card-actions.ts`; test "re-renders only the card that was tapped" |
| 26 Nov | No prefetch on touch | It fired on every scroll swipe (112 in 112) | `BoardingPassProductCard.tsx` |
| 26 Nov | Second fresh-context review (A5b, A8, B2, flags, parser): 1 blocker, 5 should-fix, fixed | Page 2 of a partial match was empty with the pipeline off; a mistyped flag stopped the API booting | commit `2dd4f305` |
| 26 Nov | Flag values are not validated at boot | A typo in a switch whose safe position is off must not take the API down | `env.schema.ts`; `flag-env.spec.ts` |
| 26 Nov | The flag-off search path changed in one place: the relaxed pass runs for every page | Page 2 of "60 partial matches" was empty; numbered pagination had the same fault | `search.service.ts`; `search-recall.spec.ts` |
| 26 Nov | Home feed personalisation needs the "marketing" consent, not analytics | D6: a personal slice only with consent; marketing is the stricter of the two existing choices. The owner can relax it | `HomeFeed.tsx` |
| 26 Nov | Home feed built on the shared list, not a second grid | One implementation to keep fast and correct | `source: { kind: 'feed' }` |
| 26 Nov | Discovery tiles inside the feed grid deferred | They need non-product cells in the grid; not before the shared list passes its re-measure | B3 "Not done" |
| 26 Nov | **Released on the owner's instruction:** merged with main (21 newer commits, one conflict: the search placeholder, main's wording kept) and pushed to `main` on both remotes as `170bf8ad` | "push to production and merge with main in both repo" | storefront live (new list markup on production category pages); API deploy: see the final report |
| 26 Nov | Before the release: API 1,949 tests, storefront 594 tests, both typechecks, both builds, search gate 125/125, and a browser check of the built storefront (heart toggle, "Load more", search screen) | The release carries changes that are not behind a flag | this log |
| 26 Nov | Confirmed before pushing that the live API runs in production mode (its docs endpoint is disabled), so unset flags are off there | An API not in production mode would have switched every new flag on | `feature-flags.ts` `flagValue` |
| 26 Nov | Performance re-measure: five of six causes fixed, veto kept for load shift on `/products`, footer landings and tap latency; second round of fixes made, not re-measured | kj-performance-engineer | section B1; commit `5dbb7a63` |
| 26 Nov | "Bestseller" only when sales say so; stars from three reviews; age line on the card | C1: honest badges; a merchandiser's pick is not a sales fact | commit `f1aeac24`; `card-rules.test.ts` |
| 26 Nov | Voice search uses the browser's recogniser; microphone allowed for our own pages only | D5; we handle no audio | commit `38efec27` |
| 26 Nov | Third performance measurement: veto kept on three findings (placeholders added under a shopper in the footer, tap delay, placeholder 20 px short); third round of fixes made | kj-performance-engineer; the tap delay was the announcement ticker animating off screen, the height gap was my own regression from the age line | section B1, third measurement |
| 26 Nov | API deploy of the release confirmed about 15:23Z, 75 minutes after the push (Railway waits for CI, which is red on six older API files, none from this work) | `GET /v1/health` reports `170bf8ad`; `GET /v1/settings/public` shows both public flags `off`; `GET /v1/feed/home` answers 200, clamps `limit=500` to 48 and rejects a bad cursor with 400 | checked from outside, read-only |
| 26 Nov | Third-round fixes committed as `b71160fd`; own height check on a local build: placeholder equals the median card at 17 of 20 width / page combinations from 320 to 1536 px, the rest within 16 px; ticker paused off screen at every width | Fourth measurement by kj-performance-engineer requested | `b71160fd` |
| 26 Nov | A11b: two search-quality measures on the admin report, from stored data, no migration; weekly job left for the owner's choice of channel | Denominator is searches the browser reported seeing, not every logged search | `a94b7914`; `search-quality.spec.ts` |
| 26 Nov | Shift+Delete clears all recent searches from the keyboard | "Clear all" was reachable only with a pointer (Tab leaves the panel) | `c6fa814b` |
| 26 Nov | Work after the release (second performance round, voice, card) is committed on the branch and NOT pushed | The owner's instruction covered the push that was made; a further push needs a further yes | final report |
| 26 Nov | **Second release on the owner's instruction** ("ok push to production in both repo and merge with main"): the twelve commits after `170bf8ad` fast-forwarded onto `main` on both remotes (main had not moved, so there was nothing to merge) | The owner asked | this log; the commit is the head of `main` |
| 26 Nov | Before the second release: API 1,953 tests, storefront 615 tests, typecheck of API, admin and storefront, builds of API, admin and storefront. Admin suite 395 of 396: one blog publish test overran its 10 s limit on a busy machine and passes in 6.4 s with a longer limit; six admin files written for another test runner cannot be loaded by this one. Neither is part of this work | Gate | this log |
| 26 Nov | **Both rollout flags stay off at the second release.** The fourth performance measurement had not reported when the owner ordered the push; the veto stands until it does | kj-performance-engineer has the veto | section 9 |
| 26 Nov | What the second release changes for everyone, with every flag off: the announcement ticker pauses when off screen; product cards show an age line, "Bestseller" only when sales say so, and stars only from three reviews; placeholders are the card's own shape; the filter bar's place is held on `/products`; the search box has a microphone where the browser supports speech recognition (microphone allowed for our own pages only, no audio handled by us); Shift+Delete clears recent searches; the admin search report has two more numbers | So that nothing in it is a surprise | commits `5dbb7a63` to the head of `main` |
