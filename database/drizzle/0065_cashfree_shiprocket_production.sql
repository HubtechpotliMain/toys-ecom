-- Phase: Cashfree + Shiprocket Production Hardening
-- Adds: shiprocket_webhook_events for idempotency deduplication

CREATE TABLE IF NOT EXISTS "shiprocket_webhook_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "payload_hash" varchar(64) NOT NULL UNIQUE,
  "awb_code" varchar(50),
  "event_type" varchar(100),
  "processed" boolean DEFAULT false NOT NULL,
  "processed_at" timestamp with time zone,
  "raw_payload" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_sr_webhook_events_awb" ON "shiprocket_webhook_events" ("awb_code");
CREATE INDEX IF NOT EXISTS "idx_sr_webhook_events_created" ON "shiprocket_webhook_events" ("created_at");

-- Ensure manifest_url column exists on shiprocket_orders (added in migration 0024, guard for safety)
ALTER TABLE "shiprocket_orders" ADD COLUMN IF NOT EXISTS "manifest_url" text;
ALTER TABLE "shiprocket_orders" ADD COLUMN IF NOT EXISTS "invoice_url" text;

-- Ensure pickup_scheduled_at column exists
ALTER TABLE "shiprocket_orders" ADD COLUMN IF NOT EXISTS "pickup_scheduled_at" timestamp with time zone;

-- Index for reconciliation queries on payment status
CREATE INDEX IF NOT EXISTS "idx_transactions_status" ON "transactions" ("status");
CREATE INDEX IF NOT EXISTS "idx_transactions_created" ON "transactions" ("created_at");

-- Index for cashfree_webhooks lookup
CREATE INDEX IF NOT EXISTS "idx_cashfree_webhooks_event_type" ON "cashfree_webhooks" ("event_type");
