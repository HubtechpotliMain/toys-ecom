-- Khilona Junction: search + discovery baseline (run on PRODUCTION Postgres 16, read-only).
-- Written by kj-conversion-analyst on 25 Nov 2026 for docs/plans/search-and-endless-feed.md.
-- Safe to run: one read-only transaction, 30 s statement timeout, ends with ROLLBACK.
-- Please send back the result of each numbered query (CSV or a screenshot is fine).
--
-- Known distortions to keep in mind when reading the numbers:
--   * every results-page render (page 2, a sort change, a filter change) is logged as a search
--   * search_analytics_daily is incremented twice per search and click (query 0 checks this)
--   * storefront searches carry no visitor key, so query 5 will show almost no keyed searches
--   * bots are not filtered out of search_logs

BEGIN READ ONLY;
SET LOCAL statement_timeout = '30s';

-- 0. Sanity: volume, identity coverage, double-count check (daily_sum / log_rows near 2 confirms it)
SELECT count(*) AS log_rows,
       count(*) FILTER (WHERE user_id IS NOT NULL)    AS with_user,
       count(*) FILTER (WHERE session_id IS NOT NULL) AS with_session,
       min(created_at) AS first_row,
       (SELECT coalesce(sum(search_count), 0) FROM search_analytics_daily
         WHERE current_date - 30 <= date) AS daily_sum
FROM search_logs
WHERE now() - interval '30 days' <= created_at;

-- 1. Top 100 queries
SELECT lower(query) AS q, count(*) AS searches,
       count(*) FILTER (WHERE result_count = 0) AS zero,
       round(avg(result_count)) AS avg_results,
       round(percentile_cont(0.5) WITHIN GROUP (ORDER BY latency_ms)) AS p50_ms,
       round(percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms)) AS p95_ms
FROM search_logs
WHERE now() - interval '30 days' <= created_at
GROUP BY 1 ORDER BY searches DESC LIMIT 100;

-- 2. Top 100 zero-result queries
SELECT lower(query) AS q, count(*) AS zero_searches, max(created_at)::date AS last_seen
FROM search_logs
WHERE now() - interval '30 days' <= created_at AND result_count = 0
GROUP BY 1 ORDER BY 2 DESC LIMIT 100;

-- 2b. Hindi-script queries. Today the normaliser shreds them before logging ("गाड़ी" is stored as "ग ड"),
--     so this counts the shredded remains: any Devanagari letter left in the stored text.
SELECT count(*) AS searches, count(*) FILTER (WHERE result_count = 0) AS zero
FROM search_logs
WHERE now() - interval '30 days' <= created_at AND query ~ '[ऀ-ॿ]';

-- 3. Zero-result rate by week and source
SELECT date_trunc('week', created_at)::date AS week, source, count(*) AS searches,
       round(100.0 * count(*) FILTER (WHERE result_count = 0) / count(*), 1) AS zero_pct
FROM search_logs
WHERE now() - interval '30 days' <= created_at
GROUP BY 1, 2 ORDER BY 1, 2;

-- 4. CTR and CTR@5 on the results page. The denominator includes page 2+ and filter/sort renders,
--    so treat the rates as a lower bound.
WITH s AS (SELECT count(*) AS n FROM search_logs
            WHERE now() - interval '30 days' <= created_at AND 0 < result_count),
     c AS (SELECT count(*) AS clicks,
                  count(*) FILTER (WHERE jsonb_extract_path_text(metadata, 'position')::int <= 5) AS top5
             FROM event_tracking
            WHERE event_name = 'search.clicked'
              AND now() - interval '30 days' <= occurred_at
              AND jsonb_extract_path_text(metadata, 'surface') = 'results')
SELECT s.n AS searches_with_results, c.clicks, c.top5,
       round(100.0 * c.clicks / nullif(s.n, 0), 1) AS ctr_pct,
       round(100.0 * c.top5  / nullif(s.n, 0), 1) AS ctr_at_5_pct
FROM s, c;

-- 5. Reformulation (a different query within 60 s) over searches that carry a visitor key.
--    Expect keyed_searches near 0 for web: that is the measurement gap, not a 0% rate.
WITH s AS (
  SELECT lower(jsonb_extract_path_text(payload, 'query')) AS q, created_at,
         lead(lower(jsonb_extract_path_text(payload, 'query'))) OVER w AS next_q,
         lead(created_at) OVER w AS next_at
  FROM cx_events
  WHERE event_type = 'search.performed'
    AND now() - interval '30 days' <= created_at
    AND coalesce(guest_id, user_id::text) IS NOT NULL
  WINDOW w AS (PARTITION BY coalesce(guest_id, user_id::text) ORDER BY created_at))
SELECT count(*) AS keyed_searches,
       count(*) FILTER (WHERE next_q IS DISTINCT FROM q AND next_q IS NOT NULL
                          AND next_at - created_at <= interval '60 seconds') AS reformulated
FROM s;

-- 6. Search to click / add-to-cart / purchase, per query (aggregate attribution; purchases are order lines)
SELECT lower(jsonb_extract_path_text(metadata, 'query')) AS q,
       count(*) FILTER (WHERE event_name = 'search.clicked') AS result_clicks,
       count(*) FILTER (WHERE event_name = 'search.suggestion_selected' AND metadata ? 'productId') AS dropdown_product_picks,
       count(*) FILTER (WHERE event_name = 'search.add_to_cart') AS add_to_cart,
       count(*) FILTER (WHERE event_name = 'search.purchase') AS purchase_lines
FROM event_tracking
WHERE event_name IN ('search.clicked', 'search.suggestion_selected', 'search.add_to_cart', 'search.purchase')
  AND now() - interval '30 days' <= occurred_at
  AND metadata ? 'query'
GROUP BY 1 ORDER BY 2 DESC LIMIT 100;

-- 7. Visitor funnel: product page, then cart, then confirmed order (key = guest_id, else user_id), plus order totals
WITH v AS (
  SELECT coalesce(guest_id, user_id::text) AS vid, event_type FROM cx_events
  WHERE now() - interval '30 days' <= created_at
    AND event_type IN ('product.viewed', 'cart.item_added')
    AND coalesce(guest_id, user_id::text) IS NOT NULL),
o AS (
  SELECT coalesce(guest_id, user_id::text) AS vid, total_amount, payment_method FROM orders
  WHERE now() - interval '30 days' <= created_at
    AND (payment_status = 'captured'
         OR (payment_method = 'cod' AND status NOT IN ('pending', 'failed', 'cancelled', 'refunded'))))
SELECT (SELECT count(DISTINCT vid) FROM v WHERE event_type = 'product.viewed')  AS pdp_visitors,
       (SELECT count(DISTINCT vid) FROM v WHERE event_type = 'cart.item_added') AS cart_visitors,
       (SELECT count(DISTINCT vid) FROM o)                                      AS buying_visitors,
       (SELECT count(DISTINCT o.vid) FROM o JOIN v ON v.vid = o.vid AND v.event_type = 'product.viewed') AS buyers_seen_on_pdp,
       (SELECT count(*) FROM o)                                                 AS confirmed_orders,
       (SELECT round(avg(total_amount)) FROM o)                                 AS aov_inr,
       (SELECT round(100.0 * count(*) FILTER (WHERE payment_method = 'cod') / nullif(count(*), 0)) FROM o) AS cod_pct;

-- 8. Existing personalised home rails (impressions undercount: logged on cache miss, not on viewport)
SELECT b.block,
       (SELECT count(*) FROM cx_recommendation_impressions i
         WHERE i.block = b.block AND now() - interval '30 days' <= i.created_at) AS impressions,
       (SELECT count(*) FROM cx_recommendation_clicks c
         WHERE c.block = b.block AND now() - interval '30 days' <= c.created_at) AS clicks
FROM (SELECT DISTINCT block FROM cx_recommendation_impressions
       WHERE now() - interval '30 days' <= created_at) b
ORDER BY 2 DESC;

ROLLBACK;
