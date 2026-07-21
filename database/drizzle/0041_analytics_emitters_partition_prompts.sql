-- Document 015 follow-ons: WhatsApp queue, analytics prompts, event_tracking partitions

-- ─── WhatsApp outbound queue (alert + marketing ready) ───────────────────────
CREATE TABLE IF NOT EXISTS "whatsapp_queue" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "to_phone" varchar(20) NOT NULL,
  "message" text NOT NULL,
  "template_slug" varchar(100),
  "template_data" jsonb,
  "status" varchar(20) NOT NULL DEFAULT 'pending',
  "attempts" integer NOT NULL DEFAULT 0,
  "max_attempts" integer NOT NULL DEFAULT 3,
  "scheduled_at" timestamptz,
  "sent_at" timestamptz,
  "last_error" text,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_whatsapp_queue_status" ON "whatsapp_queue" ("status", "scheduled_at");

ALTER TABLE "customer_preferences"
  ADD COLUMN IF NOT EXISTS "notification_whatsapp" boolean NOT NULL DEFAULT false;

-- Alert notification defaults (ops recipients) — config-driven
CREATE TABLE IF NOT EXISTS "analytics_alert_channels" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "channel" varchar(30) NOT NULL,
  "target" varchar(255) NOT NULL,
  "min_severity" varchar(20) NOT NULL DEFAULT 'warning',
  "is_active" boolean NOT NULL DEFAULT true,
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_analytics_alert_channels_active" ON "analytics_alert_channels" ("is_active", "channel");

-- ─── Prompt library: analytics insights ─────────────────────────────────────
INSERT INTO "ai_prompt_templates" ("slug", "name", "module", "description", "status")
VALUES
  ('analytics.insight_executive_summary', 'Analytics Executive Summary', 'analytics', 'C-level business summary from KPI snapshot', 'active'),
  ('analytics.insight_revenue', 'Analytics Revenue Insights', 'analytics', 'Revenue trend and growth recommendations', 'active'),
  ('analytics.insight_customer', 'Analytics Customer Insights', 'analytics', 'Acquisition and retention insights', 'active'),
  ('analytics.insight_marketing', 'Analytics Marketing Recommendations', 'analytics', 'Funnel and campaign recommendations', 'active'),
  ('analytics.insight_inventory', 'Analytics Inventory Optimization', 'analytics', 'Stock risk and replenishment insights', 'active')
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "ai_prompt_versions" (
  "template_id", "version", "status", "system_prompt", "user_prompt_template",
  "variables", "temperature", "max_tokens", "model", "provider", "response_format", "notes"
)
SELECT t.id, 1, 'production', v.system_prompt, v.user_prompt_template,
  v.variables::jsonb, v.temperature, v.max_tokens, 'gpt-4o-mini', 'openai', 'json', 'Document 015 analytics prompts'
FROM "ai_prompt_templates" t
JOIN (
  VALUES
  (
    'analytics.insight_executive_summary',
    'You are the Analytics Insights engine for Khilona Junction (premium Indian toy ecommerce). Return JSON only. Be concise and grounded in provided metrics — do not invent numbers.',
    E'Generate an executive business insight.\nFocus: {{focus}}\nDays: {{days}}\nMetrics JSON:\n{{metricsJson}}\n\nReturn JSON: { "title": string, "summary": string (2-4 sentences), "recommendations": [{ "action": string, "rationale": string, "priority": "high|medium|low" }] }',
    '["focus","days","metricsJson"]',
    0.40,
    1200
  ),
  (
    'analytics.insight_revenue',
    'You are a revenue analyst for Khilona Junction. Return JSON only. Ground claims in the metrics snapshot.',
    E'Revenue insight task.\nFocus: {{focus}}\nDays: {{days}}\nMetrics JSON:\n{{metricsJson}}\n\nReturn JSON: { "title": string, "summary": string, "recommendations": [{ "action": string, "rationale": string, "priority": "high|medium|low" }] }',
    '["focus","days","metricsJson"]',
    0.40,
    1200
  ),
  (
    'analytics.insight_customer',
    'You are a customer analytics advisor for Khilona Junction. Return JSON only.',
    E'Customer insight task.\nFocus: {{focus}}\nDays: {{days}}\nMetrics JSON:\n{{metricsJson}}\n\nReturn JSON: { "title": string, "summary": string, "recommendations": [{ "action": string, "rationale": string, "priority": "high|medium|low" }] }',
    '["focus","days","metricsJson"]',
    0.40,
    1200
  ),
  (
    'analytics.insight_marketing',
    'You are a marketing strategist for Khilona Junction (India toy retail). Return JSON only.',
    E'Marketing recommendations task.\nFocus: {{focus}}\nDays: {{days}}\nMetrics JSON:\n{{metricsJson}}\n\nReturn JSON: { "title": string, "summary": string, "recommendations": [{ "action": string, "rationale": string, "priority": "high|medium|low" }] }',
    '["focus","days","metricsJson"]',
    0.45,
    1200
  ),
  (
    'analytics.insight_inventory',
    'You are an inventory optimization advisor for Khilona Junction. Return JSON only.',
    E'Inventory optimization task.\nFocus: {{focus}}\nDays: {{days}}\nMetrics JSON:\n{{metricsJson}}\n\nReturn JSON: { "title": string, "summary": string, "recommendations": [{ "action": string, "rationale": string, "priority": "high|medium|low" }] }',
    '["focus","days","metricsJson"]',
    0.40,
    1200
  )
) AS v(slug, system_prompt, user_prompt_template, variables, temperature, max_tokens)
ON t.slug = v.slug
WHERE NOT EXISTS (
  SELECT 1 FROM "ai_prompt_versions" pv WHERE pv.template_id = t.id AND pv.version = 1
);

-- ─── Idempotency map (survives partitioned event_tracking) ───────────────────
CREATE TABLE IF NOT EXISTS "analytics_event_idempotency" (
  "idempotency_key" varchar(191) PRIMARY KEY,
  "event_id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_analytics_event_idempotency_created" ON "analytics_event_idempotency" ("created_at");

-- ─── Partition event_tracking by month (RANGE on occurred_at) ────────────────
-- Convert existing table → partitioned parent with monthly children + DEFAULT.

DO $$
BEGIN
  -- Skip if already partitioned
  IF EXISTS (
    SELECT 1 FROM pg_partitioned_table pt
    JOIN pg_class c ON c.oid = pt.partrelid
    WHERE c.relname = 'event_tracking'
  ) THEN
    RAISE NOTICE 'event_tracking already partitioned — skipping conversion';
    RETURN;
  END IF;

  ALTER TABLE "event_tracking" RENAME TO "event_tracking_legacy";
  ALTER INDEX IF EXISTS "idx_event_tracking_name_time" RENAME TO "idx_event_tracking_legacy_name_time";
  ALTER INDEX IF EXISTS "idx_event_tracking_user" RENAME TO "idx_event_tracking_legacy_user";
  ALTER INDEX IF EXISTS "idx_event_tracking_session" RENAME TO "idx_event_tracking_legacy_session";
  ALTER INDEX IF EXISTS "idx_event_tracking_source" RENAME TO "idx_event_tracking_legacy_source";
  ALTER INDEX IF EXISTS "idx_event_tracking_brand" RENAME TO "idx_event_tracking_legacy_brand";
  ALTER INDEX IF EXISTS "idx_event_tracking_unprocessed" RENAME TO "idx_event_tracking_legacy_unprocessed";
  ALTER INDEX IF EXISTS "idx_event_tracking_occurred_at" RENAME TO "idx_event_tracking_legacy_occurred_at";
  ALTER INDEX IF EXISTS "uq_event_tracking_idempotency" RENAME TO "uq_event_tracking_legacy_idempotency";
  ALTER INDEX IF EXISTS "idx_event_tracking_metadata_gin" RENAME TO "idx_event_tracking_legacy_metadata_gin";

  CREATE TABLE "event_tracking" (
    "id" uuid NOT NULL DEFAULT gen_random_uuid(),
    "event_name" varchar(100) NOT NULL,
    "user_id" uuid REFERENCES "users"("id"),
    "session_id" varchar(100),
    "anonymous_id" varchar(100),
    "brand_id" uuid,
    "source_module" varchar(50) NOT NULL DEFAULT 'api',
    "idempotency_key" varchar(191),
    "event_version" integer NOT NULL DEFAULT 1,
    "processed_at" timestamptz,
    "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
    "occurred_at" timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY ("id", "occurred_at")
  ) PARTITION BY RANGE ("occurred_at");

  -- Monthly partitions (2025-Q4 through 2027) + DEFAULT catch-all
  CREATE TABLE "event_tracking_default" PARTITION OF "event_tracking" DEFAULT;

  CREATE TABLE "event_tracking_y2025m10" PARTITION OF "event_tracking" FOR VALUES FROM ('2025-10-01') TO ('2025-11-01');
  CREATE TABLE "event_tracking_y2025m11" PARTITION OF "event_tracking" FOR VALUES FROM ('2025-11-01') TO ('2025-12-01');
  CREATE TABLE "event_tracking_y2025m12" PARTITION OF "event_tracking" FOR VALUES FROM ('2025-12-01') TO ('2026-01-01');
  CREATE TABLE "event_tracking_y2026m01" PARTITION OF "event_tracking" FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
  CREATE TABLE "event_tracking_y2026m02" PARTITION OF "event_tracking" FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');
  CREATE TABLE "event_tracking_y2026m03" PARTITION OF "event_tracking" FOR VALUES FROM ('2026-03-01') TO ('2026-04-01');
  CREATE TABLE "event_tracking_y2026m04" PARTITION OF "event_tracking" FOR VALUES FROM ('2026-04-01') TO ('2026-05-01');
  CREATE TABLE "event_tracking_y2026m05" PARTITION OF "event_tracking" FOR VALUES FROM ('2026-05-01') TO ('2026-06-01');
  CREATE TABLE "event_tracking_y2026m06" PARTITION OF "event_tracking" FOR VALUES FROM ('2026-06-01') TO ('2026-07-01');
  CREATE TABLE "event_tracking_y2026m07" PARTITION OF "event_tracking" FOR VALUES FROM ('2026-07-01') TO ('2026-08-01');
  CREATE TABLE "event_tracking_y2026m08" PARTITION OF "event_tracking" FOR VALUES FROM ('2026-08-01') TO ('2026-09-01');
  CREATE TABLE "event_tracking_y2026m09" PARTITION OF "event_tracking" FOR VALUES FROM ('2026-09-01') TO ('2026-10-01');
  CREATE TABLE "event_tracking_y2026m10" PARTITION OF "event_tracking" FOR VALUES FROM ('2026-10-01') TO ('2026-11-01');
  CREATE TABLE "event_tracking_y2026m11" PARTITION OF "event_tracking" FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');
  CREATE TABLE "event_tracking_y2026m12" PARTITION OF "event_tracking" FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');
  CREATE TABLE "event_tracking_y2027m01" PARTITION OF "event_tracking" FOR VALUES FROM ('2027-01-01') TO ('2027-02-01');
  CREATE TABLE "event_tracking_y2027m02" PARTITION OF "event_tracking" FOR VALUES FROM ('2027-02-01') TO ('2027-03-01');
  CREATE TABLE "event_tracking_y2027m03" PARTITION OF "event_tracking" FOR VALUES FROM ('2027-03-01') TO ('2027-04-01');
  CREATE TABLE "event_tracking_y2027m04" PARTITION OF "event_tracking" FOR VALUES FROM ('2027-04-01') TO ('2027-05-01');
  CREATE TABLE "event_tracking_y2027m05" PARTITION OF "event_tracking" FOR VALUES FROM ('2027-05-01') TO ('2027-06-01');
  CREATE TABLE "event_tracking_y2027m06" PARTITION OF "event_tracking" FOR VALUES FROM ('2027-06-01') TO ('2027-07-01');

  INSERT INTO "event_tracking" (
    "id", "event_name", "user_id", "session_id", "anonymous_id", "brand_id",
    "source_module", "idempotency_key", "event_version", "processed_at", "metadata", "occurred_at"
  )
  SELECT
    "id", "event_name", "user_id", "session_id", "anonymous_id", "brand_id",
    COALESCE("source_module", 'api'), "idempotency_key", COALESCE("event_version", 1),
    "processed_at", COALESCE("metadata", '{}'::jsonb), COALESCE("occurred_at", now())
  FROM "event_tracking_legacy";

  -- Backfill idempotency map
  INSERT INTO "analytics_event_idempotency" ("idempotency_key", "event_id", "created_at")
  SELECT "idempotency_key", "id", COALESCE("occurred_at", now())
  FROM "event_tracking_legacy"
  WHERE "idempotency_key" IS NOT NULL
  ON CONFLICT DO NOTHING;

  CREATE INDEX "idx_event_tracking_name_time" ON "event_tracking" ("event_name", "occurred_at");
  CREATE INDEX "idx_event_tracking_user" ON "event_tracking" ("user_id");
  CREATE INDEX "idx_event_tracking_session" ON "event_tracking" ("session_id");
  CREATE INDEX "idx_event_tracking_source" ON "event_tracking" ("source_module", "occurred_at");
  CREATE INDEX "idx_event_tracking_brand" ON "event_tracking" ("brand_id", "occurred_at");
  CREATE INDEX "idx_event_tracking_unprocessed" ON "event_tracking" ("processed_at");
  CREATE INDEX "idx_event_tracking_occurred_brin" ON "event_tracking" USING BRIN ("occurred_at");
  CREATE INDEX "idx_event_tracking_metadata_gin" ON "event_tracking" USING gin ("metadata");

  DROP TABLE "event_tracking_legacy";
END $$;

-- Ensure future monthly partitions (callable from AggregationEngine)
CREATE OR REPLACE FUNCTION analytics_ensure_event_partition(p_year int, p_month int)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  part_name text;
  from_ts text;
  to_ts text;
  next_year int;
  next_month int;
BEGIN
  part_name := format('event_tracking_y%sm%s', p_year, lpad(p_month::text, 2, '0'));
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = part_name) THEN
    RETURN;
  END IF;
  from_ts := format('%s-%s-01', p_year, lpad(p_month::text, 2, '0'));
  next_month := CASE WHEN p_month = 12 THEN 1 ELSE p_month + 1 END;
  next_year := CASE WHEN p_month = 12 THEN p_year + 1 ELSE p_year END;
  to_ts := format('%s-%s-01', next_year, lpad(next_month::text, 2, '0'));
  EXECUTE format(
    'CREATE TABLE IF NOT EXISTS %I PARTITION OF event_tracking FOR VALUES FROM (%L) TO (%L)',
    part_name, from_ts, to_ts
  );
END $$;

CREATE OR REPLACE FUNCTION analytics_ensure_event_partitions_ahead(months_ahead int DEFAULT 3)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  i int;
  d date;
BEGIN
  FOR i IN 0..months_ahead LOOP
    d := (date_trunc('month', now()) + (i || ' months')::interval)::date;
    PERFORM analytics_ensure_event_partition(EXTRACT(YEAR FROM d)::int, EXTRACT(MONTH FROM d)::int);
  END LOOP;
END $$;
