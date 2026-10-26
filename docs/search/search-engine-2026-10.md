# Product search — Oct 2026 rebuild

Owner-facing reference for how storefront and admin search work, how to deploy
it, and how it was measured. Supersedes the "Phase 5" notes in
`docs/architecture/ADR-003-search.md` (the async-indexing decision there still
stands).

## 1. What was wrong (audit, 26 Oct 2026)

| # | Finding | Evidence |
|---|---------|----------|
| 1 | Production search runs on the **Postgres fallback**. Meilisearch is reachable but has no products index, so typo tolerance never applied. | `/v1/search?q=puzle` → 0 results, `processingTimeMs: 0`; the configured instance listed 0 indexes. |
| 2 | Enabling Meilisearch as-is would have returned **0 results for everything**: the API switched to the engine as soon as `MEILISEARCH_HOST` was set, even with an empty index. | `SearchGatewayService` had no readiness check. |
| 3 | The fallback matched the **whole phrase** against the product name only. | Top zero-result queries in `search_analytics_daily`: "rc cars" (83), "board games" (84), "outdoor" (94). |
| 4 | The header dropdown called the full `/search` endpoint on every debounced keystroke, which **logged each keystroke as a search**. | "R", "Dro", "Soft t", "{search_term_string}" among the top logged queries; "trending" was built from them. |
| 5 | Enter in the dropdown opened the **first suggestion** instead of searching for what was typed. | `activeIndex` defaulted to 0. |
| 6 | Seeded synonyms were wrong: doll → barbie/action figure, remote control → drone, toy → game. | `search_synonyms` (7 rows, never edited). |
| 7 | Filter values from the query string were interpolated into the Meilisearch filter expression (**filter injection**). | `categoryId="x" OR isActive = false …` |
| 8 | The indexer used 6 sequential queries per product, and set `inStock = isActive`. | ~2,700 queries per 450-product reindex. |
| 9 | Category/subcategory names were not searchable; `/search/suggestions` returned empty product labels (the index only returns ids). | — |
| 10 | Admin: Ctrl+K on the product wizard opened two palettes; global search only matched page names. | — |

## 2. Architecture

```
Storefront dropdown ──GET /search/autocomplete──┐   (not logged; cached 60s)
Results page ─────────GET /search?q&page&…──────┤   (logged once per search)
Mobile app ───────────GET /search, /suggestions─┤   (contracts unchanged)
                                                ▼
                     planQuery: normalise → intent (price/age) → strip filler
                                → spelling (catalogue vocabulary, in memory)
                                                ▼
                     ProductRetrievalService
                       ├─ Meilisearch (when READY: index holds ≥90% of products)
                       │    timeout 1.2s · circuit breaker (3 failures → 30s)
                       └─ Postgres fallback (bounded, paginated, per-word match)
                                                ▼
                     hydrate ids from Postgres (prices/stock never from the index)
```

- **Source of truth stays Postgres.** The index holds only what search matches,
  filters and ranks on; every displayed field is re-read at hydration, so a
  lagging index cannot show a stale price or a now-unpublished product.
- **Indexing:** `ProductDocumentBuilder` builds documents in batches of 500
  with four queries per batch. Full rebuilds go into `products__rebuild`,
  are verified against the visible-product count, then **swapped atomically**
  (`swapIndexes`); the live index serves throughout. A Redis lock prevents
  the API and worker from rebuilding at the same time.
- **Sync:** every product/variant/category/brand write already publishes a
  search-sync event (BullMQ, 5 attempts, exponential backoff, persisted in
  `search_sync_queue`). Category and brand changes now re-sync their products.
  A **6-hourly reconciliation rebuild** catches stock movements from orders
  and any event lost while Redis/Meilisearch was down.
- **First boot:** if the engine is enabled but the index is not ready, the API
  builds it in the background and keeps answering from Postgres until done.

## 3. Relevance

Ranking rules (in order): `words, typo, proximity, attribute, sort, exactness,
stockRank:desc, boost:desc, popularityScore:desc`. The last three only break
ties, so they can never lift a weaker text match.

Searchable attributes, strongest first: name → subcategory → category →
synonyms → keywords → brand → hidden keywords → short description → SKUs/MPN
→ description.

- **Typos:** 1 typo from 5 letters, 2 from 8 letters. Never on SKUs. At 4
  letters, "lego" matched "legs".
- **Whole words on the results page.** Prefix matching is only for the
  dropdown, otherwise "car" matched "Cartoon".
- **Spelling layer** (`text/spell-corrector.ts`): corrections come from the
  live catalogue's own vocabulary, with bounded edit distance. It also splits
  run-together words ("hotwheels", "softtoy").
  - High confidence → "Showing results for X · Search instead for Y".
  - Lower confidence → "Did you mean X?".
  - A different first letter ("iphone" → "phone") is never auto-applied.
- **Synonyms** (`text/curated-synonyms.ts`), reviewed against the catalogue:
  - Equivalences such as rc ↔ remote control and diecast ↔ die cast.
  - One-way Hinglish terms: gaadi → car, gudiya → doll, bandook → gun.
  - Singular/plural pairs generated from category names.
  - Admin rows are still honoured; the 7 unreviewed seed rows are ignored.
- **Not synonyms:** brands the store does not carry ("hot wheels", "lego",
  "nerf") get an honest "We don't stock … — you might like die-cast cars"
  note, never relabelled results.
- **Intent:** "under 500", "1000 se kam", "for 5 year old", "3–5 years" and
  "6 months" become price/age filters, shown as "Understood:" chips.
- **Adult-intent queries** ("sex toys", "adult toys") return an honest zero on a
  children's store; "board game for adults" is unaffected.

## 4. Storefront

- Dropdown (desktop inline, mobile overlay — one shared hook):
  - Behaviour: 180 ms debounce, starts at 2 characters, abort + sequence
    guard (no stale overwrite), 30-entry prefix memo.
  - Keyboard: nothing highlighted by default, so Enter searches what was
    typed. ↑/↓ moves the highlight, Escape clears it then closes, Tab closes,
    and the IME composition guard stops Hindi input from submitting early.
  - Accessibility: `role=combobox`, `aria-activedescendant` and
    `role=option`, plus a live-region count.
  - Sections: Searches → Categories (with counts) → Brands → Products
    (thumbnail, price, MRP) → "See all N results".
- Results page `/search` (URL = full state; noindex as before):
  - Heading and result count, sort, a category facet built from the results,
    and the existing price/brand/availability drawer.
  - Every link preserves the other parameters, and pagination is 24 per page.
  - Notices for corrections, partial matches, brands the store doesn't carry
    and degraded mode.
  - An engine error shows "Search is unavailable"; it is never presented as
    zero results.
- Analytics (first-party, no personal data): suggestion selected, correction
  accepted, result click with position, and search-attributed add-to-cart and
  purchase (sessionStorage, 30 min, keyed by product slug). Order numbers,
  phone numbers and e-mails typed into search are never stored.

## 5. Admin

- **Ctrl/Cmd+K palette:**
  - Searches products (PLM), orders and customers, plus pages.
  - Each record type is queried only if the admin holds `plm:read`,
    `orders:read` or `customers:read`; the API enforces the same permission,
    and a 403 renders "No access".
  - Debounced and abortable, with loading/error states and combobox semantics.
- **Shortcut conflict:** the product wizard claims Ctrl+K in the capture
  phase; the topbar ignores already-handled events.
- **Search platform → Dashboard:**
  - Engine status (documents, circuit state).
  - Searches, zero-result rate, CTR, add-to-cart rate and purchase rate. A
    rate with no data shows "—", never 0%.
  - p50/p95 latency by source.
  - Queries that are clicked but not purchased.

## 6. Environment variables (names only)

| Service | Variable | Notes |
|---------|----------|-------|
| API + worker (Railway) | `MEILISEARCH_HOST` | `https://…` of the Meilisearch service (or the Railway private URL). |
| API + worker (Railway) | `MEILISEARCH_API_KEY` | Use the **Default Admin API Key** — not the master key, not the search key. The search key cannot create indexes or change settings; the master key can mint keys. |
| API + worker | `SEARCH_ENABLED` | Optional; `false` forces the Postgres fallback. |
| API + worker | `MEILISEARCH_INDEX_PREFIX` | Optional, e.g. `staging_`, to share one instance between environments. |
| Storefront/Admin (Vercel) | none new | All search calls go through the existing API; no Meilisearch key reaches a browser. |

## 7. Deployment

1. **Railway → Meilisearch service:** confirm it is v1.9+ and has a persistent
   volume. Copy its *Default Admin API Key*: `GET /keys` with the master key,
   from a trusted shell.
2. **Railway → API and worker services:** set `MEILISEARCH_HOST` and
   `MEILISEARCH_API_KEY` (the admin key) on **both** services.
3. Deploy the API (`main`). On boot it:
   - applies index settings;
   - sees an empty index and builds it in the background (~15–20 s for 450
     products);
   - keeps serving the Postgres fallback until the index is ready.
   Watch the logs for `Products index rebuilt: N/N documents`.
4. Verify:
   - `GET /v1/search/health` → `{"ok":true,"status":"healthy","ready":true}`;
   - `GET /v1/search?q=puzle` → puzzles, with `correction.mode = "auto"`;
   - Admin → Search platform → Dashboard shows "Meilisearch · N products indexed".
5. Deploy the storefront and admin (Vercel). Their new calls fall back
   gracefully if the API is older, but the API should go first.
6. To roll back: set `SEARCH_ENABLED=false` on the API. Search returns to the
   (now improved) Postgres fallback with no data changes.

## 8. Tests and measurement

Automated (all run 26 Oct 2026):

| Suite | Result |
|-------|--------|
| API unit/behaviour: `search-text.spec.ts`, `search-engine.spec.ts`, plus existing search specs | 73 search tests pass; full API suite 1,102 pass. The 2 failures in `auth-transport.spec.ts` are pre-existing and unrelated (no auth files changed). |
| Storefront: hook, overlay, URL/grouping | 22 search tests pass; full suite 276/276. |
| Admin: command palette | 6 pass; full unit suite 279/280. The blog publish-flow test times out under parallel load and passes alone. |
| Typecheck (api, web, admin), ESLint on changed files, `nest build` | clean |

Relevance evaluation: `apps/api/scripts/search/relevance-eval.ts`, with 133
synthetic queries labelled by predicate over the real catalogue (450
products). It ran against an isolated `kjeval_products` index on the Railway
instance and through the real pipeline. "Baseline" replays the pre-change
Postgres query that production answers with today. These are synthetic
queries, not production analytics.

| Metric (124 queries that should match) | New | Baseline |
|---|---|---|
| Hit@5 (a relevant product in the top 5) | **99.2%** | 68.5% |
| Precision@5 | 97.4% | — |
| Top-1 relevant | 97.6% | — |
| Zero-result rate | **0.8%** | 31.5% |
| Typos (20) hit@5 | 95% | 5% |
| Price/age intent (5) hit@5 | 100% | 0% |
| SKU / model numbers (4) hit@5 | 100% | 0% |
| Negative queries (9, store doesn't sell) answered honestly | 9/9 | 9/9 |
| Correction accuracy (19 with an expected word) | 89% | — |

The one remaining miss is "tedy bear". It gets "Did you mean teddy bear?" by
design, because 4-letter typos are offered, not applied.

**Latency:**
- Meilisearch processing: p50 1 ms, p95 2 ms.
- End-to-end service time measured *from a laptop in India to Railway
  Singapore over the public internet*: ~2 s. That is several sequential
  database round-trips at ~150–300 ms each; it is not representative of the
  same-region API (Postgres ~10 ms per query).
- Production p50/p95 is now reported on the admin dashboard from real
  `search_logs`.
- No load test was run; no capacity claim is made.

### Manual test matrix (staging / production after deploy)

| # | Action | Expected |
|---|--------|----------|
| 1 | Type "pu" in the header | Dropdown: "pu", popular searches, categories with counts, products with price; no page navigation |
| 2 | Type "puzle", press Enter (nothing highlighted) | `/search?q=puzle` → "Showing results for puzzle · Search instead for puzle" |
| 3 | Click "Search instead for puzle" | `&exact=1`, zero results with recovery, no auto-correction |
| 4 | ↓ to a product, Enter | Opens that product (not the search page) |
| 5 | "rc car under 1000" | "Understood: Under ₹1,000" chip; all prices ≤ ₹1,000 |
| 6 | "hot wheels" | "We don't stock "hot wheels". You might like: die cast car" |
| 7 | "board games", then the "Board Games" category chip | Results narrow; URL gains `category=`; Back restores the previous state |
| 8 | Page 2, then change sort | Sort keeps the filters and resets to page 1 |
| 9 | Mobile (375 px): open the overlay, type, Back button | Back closes the overlay; no horizontal scroll; category chips scroll sideways |
| 10 | Stop Meilisearch (or set a wrong key) | Results still appear (fallback) with the "simplified mode" note; admin dashboard shows the engine unavailable |
| 11 | Admin with only `orders:read`: Ctrl+K, type an order number | Orders group only; Enter opens the order |
| 12 | Product wizard: Ctrl+K | Only the wizard palette opens |
| 13 | Edit a product's price in admin | Search order/filters update within seconds; displayed price is immediately correct (hydrated from Postgres) |

## 9. Known limitations / next steps

1. Production has not been switched yet: it needs the admin API key and a
   deploy (section 7).
2. `search_synonyms` still holds the 7 unreviewed seed rows; they are ignored
   at sync time but still visible in the admin Synonyms tab. Deactivate them
   there.
3. Spelling suggestions for 4-letter typos are "did you mean" only.
4. The 6-hourly reconciliation is the only path for stock changes that come
   from orders; publishing a sync event from the inventory service would make
   in-stock ranking real-time.
5. Brand suggestions are mostly empty: 99% of products are "Khilona Junction"
   or "Generic".
