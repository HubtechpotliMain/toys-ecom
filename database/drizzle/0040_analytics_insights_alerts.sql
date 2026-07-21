-- Phase 15.5–15.6 — AI Insights + Alerts & Performance (Document 015)

CREATE TABLE IF NOT EXISTS "analytics_insights" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "insight_type" varchar(50) NOT NULL,
  "title" varchar(255) NOT NULL,
  "summary" text NOT NULL,
  "recommendations" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "metrics_snapshot" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "status" varchar(30) NOT NULL DEFAULT 'ready',
  "correlation_id" varchar(100),
  "model" varchar(100),
  "provider" varchar(50),
  "feedback" varchar(30),
  "feedback_note" text,
  "generated_by" uuid,
  "brand_id" uuid,
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_analytics_insights_type" ON "analytics_insights" ("insight_type", "created_at");
CREATE INDEX IF NOT EXISTS "idx_analytics_insights_status" ON "analytics_insights" ("status");

CREATE TABLE IF NOT EXISTS "analytics_alert_rules" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" varchar(120) NOT NULL UNIQUE,
  "name" varchar(255) NOT NULL,
  "description" text,
  "alert_type" varchar(50) NOT NULL,
  "metric_key" varchar(100) NOT NULL,
  "operator" varchar(20) NOT NULL DEFAULT 'lt',
  "threshold" numeric(18, 4) NOT NULL,
  "window_hours" integer NOT NULL DEFAULT 24,
  "severity" varchar(20) NOT NULL DEFAULT 'warning',
  "cooldown_minutes" integer NOT NULL DEFAULT 360,
  "is_active" boolean NOT NULL DEFAULT true,
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_analytics_alert_rules_active" ON "analytics_alert_rules" ("is_active", "alert_type");

CREATE TABLE IF NOT EXISTS "analytics_alert_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "rule_id" uuid REFERENCES "analytics_alert_rules"("id") ON DELETE SET NULL,
  "alert_type" varchar(50) NOT NULL,
  "severity" varchar(20) NOT NULL DEFAULT 'warning',
  "title" varchar(255) NOT NULL,
  "message" text NOT NULL,
  "metric_key" varchar(100),
  "metric_value" numeric(18, 4),
  "threshold" numeric(18, 4),
  "status" varchar(30) NOT NULL DEFAULT 'open',
  "acknowledged_by" uuid,
  "acknowledged_at" timestamptz,
  "resolved_at" timestamptz,
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_analytics_alert_events_status" ON "analytics_alert_events" ("status", "created_at");
CREATE INDEX IF NOT EXISTS "idx_analytics_alert_events_type" ON "analytics_alert_events" ("alert_type", "created_at");
CREATE INDEX IF NOT EXISTS "idx_analytics_alert_events_rule" ON "analytics_alert_events" ("rule_id");

CREATE TABLE IF NOT EXISTS "analytics_aggregation_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "run_type" varchar(50) NOT NULL,
  "status" varchar(30) NOT NULL DEFAULT 'running',
  "from_date" date,
  "to_date" date,
  "rows_touched" integer NOT NULL DEFAULT 0,
  "duration_ms" integer,
  "error_message" text,
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_analytics_agg_runs_type" ON "analytics_aggregation_runs" ("run_type", "created_at");
CREATE INDEX IF NOT EXISTS "idx_analytics_agg_runs_status" ON "analytics_aggregation_runs" ("status");

-- Seed config-driven alert rules
INSERT INTO "analytics_alert_rules" ("slug", "name", "description", "alert_type", "metric_key", "operator", "threshold", "window_hours", "severity", "cooldown_minutes")
VALUES
  ('low-revenue-24h', 'Low Revenue (24h)', 'Revenue in last 24h below threshold', 'low_revenue', 'revenue', 'lt', '5000', 24, 'critical', 360),
  ('sales-drop-24h', 'Sales Drop', 'Orders drop >40% vs prior window', 'sales_drop', 'order_growth_pct', 'lt', '-40', 24, 'warning', 360),
  ('sales-spike-24h', 'Sales Spike', 'Orders surge >100% vs prior window', 'sales_spike', 'order_growth_pct', 'gt', '100', 24, 'info', 360),
  ('inventory-risk', 'Inventory Risk', 'Low-stock SKUs exceed threshold', 'inventory_risk', 'low_stock_skus', 'gt', '10', 24, 'warning', 180),
  ('high-return-rate', 'High Return Rate', 'Return rate above 8%', 'high_return_rate', 'return_rate', 'gt', '8', 168, 'warning', 720),
  ('ai-budget-limit', 'AI Budget Limit', 'AI spend (7d) exceeds budget', 'ai_budget_limit', 'ai_cost_7d', 'gt', '5000', 168, 'critical', 360),
  ('search-errors', 'Search Errors', 'Zero-result searches elevated', 'search_errors', 'zero_result_searches', 'gt', '50', 24, 'warning', 360)
ON CONFLICT ("slug") DO NOTHING;

-- Performance helper indexes on hot analytics paths
CREATE INDEX IF NOT EXISTS "idx_event_tracking_occurred_at" ON "event_tracking" ("occurred_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_orders_created_cancelled" ON "orders" ("created_at") WHERE "cancelled_at" IS NULL;
