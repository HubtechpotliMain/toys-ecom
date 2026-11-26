-- Khilona Junction: discovery metrics on the M1 events (run on production Postgres 16, read-only).
-- Companion to docs/plans/search-and-endless-feed.md, section 4. Written 26 Nov 2026.
--
-- STATUS: written against the schema in database/src/schema, NOT yet run (there is no
-- local database on the development machine). Treat the first run as the test.
-- These only return rows for the period AFTER the M1 release is deployed.
--
-- What M1 records (apps/web/lib/analytics/first-party.ts, apps/api search + analytics modules):
--   event_tracking.event_name   session.started | search.viewed | list.click | list.impression
--                               | checkout.started | nav.back_restore | search.recovery_click
--   event_tracking.session_id   one browser tab's visit (30 idle minutes ends it)
--   event_tracking.anonymous_id the visitor's guest id (same value as orders.guest_id)
--   event_tracking.metadata     ids, positions and counts only; a search is referred to by
--                               searchId = search_logs.id (the words live only in search_logs)
--   search_logs                 one row per search (first page only); session_id holds the guest id
--
-- Written without the "greater than" character on purpose (a local tool mishandles it).

BEGIN READ ONLY;
SET LOCAL statement_timeout = '30s';

-- 1. North star: orders per 100 visits that used search (per day).
--    A visit "used search" when it has a search.viewed event. An order belongs to a visit
--    when the same guest placed it within 24 hours after the visit started.
WITH visits AS (
  SELECT session_id, min(anonymous_id) AS guest, min(occurred_at) AS started_at,
         bool_or(event_name = 'search.viewed') AS used_search
  FROM event_tracking
  WHERE now() - interval '30 days' <= occurred_at AND session_id IS NOT NULL
    AND event_name IN ('session.started', 'search.viewed', 'list.click', 'checkout.started')
  GROUP BY session_id),
-- Each order is credited to ONE visit: the guest's latest visit that started before the
-- order, within 24 hours. (A guest with three tabs open is three visits; without this
-- the same order would count three times.)
bought AS (
  SELECT DISTINCT ON (o.id) v.session_id
  FROM orders o
  JOIN visits v ON v.guest = o.guest_id
   AND v.started_at <= o.created_at AND o.created_at <= v.started_at + interval '24 hours'
  WHERE now() - interval '31 days' <= o.created_at
    AND (o.payment_status = 'captured'
         OR (o.payment_method = 'cod' AND o.status NOT IN ('pending', 'failed', 'cancelled', 'refunded')))
  ORDER BY o.id, v.started_at DESC)
SELECT v.started_at::date AS day,
       count(*) FILTER (WHERE v.used_search) AS search_visits,
       count(b.session_id) FILTER (WHERE v.used_search) AS search_visits_with_order,
       round(100.0 * count(b.session_id) FILTER (WHERE v.used_search)
             / nullif(count(*) FILTER (WHERE v.used_search), 0), 2) AS orders_per_100_search_visits,
       count(*) AS all_visits,
       round(100.0 * count(b.session_id) / nullif(count(*), 0), 2) AS orders_per_100_visits
FROM visits v LEFT JOIN (SELECT DISTINCT session_id FROM bought) b ON b.session_id = v.session_id
GROUP BY 1 ORDER BY 1;

-- 2. Zero-result rate and click-through, per day. One row in search_logs is one search now
--    (page 2 and later are no longer counted), so these are true rates.
WITH s AS (
  SELECT id, created_at::date AS day, result_count FROM search_logs
  WHERE now() - interval '30 days' <= created_at),
clicks AS (
  SELECT jsonb_extract_path_text(metadata, 'searchId') AS search_id,
         min(jsonb_extract_path_text(metadata, 'position')::int) AS best_position
  FROM event_tracking
  WHERE event_name = 'list.click' AND now() - interval '30 days' <= occurred_at
    AND jsonb_extract_path_text(metadata, 'surface') = 'search'
    AND jsonb_extract_path_text(metadata, 'searchId') IS NOT NULL
  GROUP BY 1)
SELECT s.day, count(*) AS searches,
       round(100.0 * count(*) FILTER (WHERE s.result_count = 0) / count(*), 1) AS zero_result_pct,
       round(100.0 * count(c.search_id) / nullif(count(*) FILTER (WHERE 0 < s.result_count), 0), 1) AS ctr_pct,
       round(100.0 * count(c.search_id) FILTER (WHERE c.best_position <= 5)
             / nullif(count(*) FILTER (WHERE 0 < s.result_count), 0), 1) AS ctr_at_5_pct
FROM s LEFT JOIN clicks c ON c.search_id = s.id::text
GROUP BY 1 ORDER BY 1;

-- 3. Reformulation: a visit that viewed a search, did not click it, and viewed a different
--    search within 60 seconds. The words are compared in search_logs, joined by id.
--    A search counts once per visit even if the page was shown again (Back).
WITH first_view AS (
  SELECT DISTINCT ON (session_id, jsonb_extract_path_text(metadata, 'searchId'))
         session_id, occurred_at, jsonb_extract_path_text(metadata, 'searchId') AS search_id
  FROM event_tracking
  WHERE event_name = 'search.viewed' AND now() - interval '30 days' <= occurred_at
  ORDER BY session_id, jsonb_extract_path_text(metadata, 'searchId'), occurred_at),
v AS (
  SELECT e.session_id, e.occurred_at, lower(l.query) AS q, e.search_id,
         lead(lower(l.query)) OVER w AS next_q,
         lead(e.occurred_at) OVER w AS next_at
  FROM first_view e
  JOIN search_logs l ON l.id::text = e.search_id
  WINDOW w AS (PARTITION BY e.session_id ORDER BY e.occurred_at)),
clicked AS (
  SELECT DISTINCT jsonb_extract_path_text(metadata, 'searchId') AS search_id
  FROM event_tracking
  WHERE event_name = 'list.click' AND now() - interval '30 days' <= occurred_at)
SELECT count(*) AS searches_viewed,
       count(*) FILTER (WHERE v.next_q IS DISTINCT FROM v.q AND v.next_q IS NOT NULL
                          AND v.next_at - v.occurred_at <= interval '60 seconds'
                          AND c.search_id IS NULL) AS reformulated,
       round(100.0 * count(*) FILTER (WHERE v.next_q IS DISTINCT FROM v.q AND v.next_q IS NOT NULL
                          AND v.next_at - v.occurred_at <= interval '60 seconds'
                          AND c.search_id IS NULL) / nullif(count(*), 0), 1) AS reformulation_pct
FROM v LEFT JOIN clicked c ON c.search_id = v.search_id;

-- 4. Hindi-script demand, now that the text is stored as typed.
SELECT date_trunc('week', created_at)::date AS week, count(*) AS searches,
       count(*) FILTER (WHERE query ~ '[ऀ-ॿ]') AS hindi_script,
       round(100.0 * count(*) FILTER (WHERE query ~ '[ऀ-ॿ]') / count(*), 1) AS hindi_script_pct,
       count(*) FILTER (WHERE query ~ '[ऀ-ॿ]' AND result_count = 0) AS hindi_script_zero
FROM search_logs WHERE now() - interval '30 days' <= created_at
GROUP BY 1 ORDER BY 1;

-- 5. Visits that reached checkout, and how often Back restored a list.
SELECT occurred_at::date AS day,
       count(DISTINCT session_id) FILTER (WHERE event_name = 'session.started') AS visits,
       count(DISTINCT session_id) FILTER (WHERE event_name = 'checkout.started') AS visits_reaching_checkout,
       count(*) FILTER (WHERE event_name = 'nav.back_restore') AS back_restores
FROM event_tracking
WHERE now() - interval '30 days' <= occurred_at
  AND event_name IN ('session.started', 'checkout.started', 'nav.back_restore')
GROUP BY 1 ORDER BY 1;

ROLLBACK;
