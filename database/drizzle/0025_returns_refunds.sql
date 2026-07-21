-- OMS Phase 9.3 — Returns, Refunds, Credit Notes

ALTER TABLE "returns" ADD COLUMN IF NOT EXISTS "warehouse_id" uuid REFERENCES "warehouses"("id");
ALTER TABLE "returns" ADD COLUMN IF NOT EXISTS "return_number" varchar(30);
ALTER TABLE "returns" ADD COLUMN IF NOT EXISTS "return_type" varchar(20) DEFAULT 'return' NOT NULL;
ALTER TABLE "returns" ADD COLUMN IF NOT EXISTS "reviewed_by" uuid;
ALTER TABLE "returns" ADD COLUMN IF NOT EXISTS "reviewed_at" timestamp with time zone;
ALTER TABLE "returns" ADD COLUMN IF NOT EXISTS "pickup_scheduled_at" timestamp with time zone;
ALTER TABLE "returns" ADD COLUMN IF NOT EXISTS "received_at" timestamp with time zone;
ALTER TABLE "returns" ADD COLUMN IF NOT EXISTS "qc_completed_at" timestamp with time zone;
ALTER TABLE "returns" ADD COLUMN IF NOT EXISTS "qc_notes" text;
ALTER TABLE "returns" ADD COLUMN IF NOT EXISTS "rejection_reason" text;

CREATE INDEX IF NOT EXISTS "idx_returns_status" ON "returns" ("status");
CREATE INDEX IF NOT EXISTS "idx_returns_number" ON "returns" ("return_number");

ALTER TABLE "return_items" ADD COLUMN IF NOT EXISTS "qc_disposition" varchar(30);
ALTER TABLE "return_items" ADD COLUMN IF NOT EXISTS "qc_notes" text;
ALTER TABLE "return_items" ADD COLUMN IF NOT EXISTS "restocked" boolean DEFAULT false NOT NULL;

ALTER TABLE "refunds" ADD COLUMN IF NOT EXISTS "return_id" uuid REFERENCES "returns"("id");
ALTER TABLE "refunds" ADD COLUMN IF NOT EXISTS "refund_number" varchar(30);
ALTER TABLE "refunds" ADD COLUMN IF NOT EXISTS "refund_type" varchar(20) DEFAULT 'full' NOT NULL;
ALTER TABLE "refunds" ADD COLUMN IF NOT EXISTS "refund_method" varchar(30) DEFAULT 'original' NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_refunds_return" ON "refunds" ("return_id");

ALTER TABLE "exchanges" ADD COLUMN IF NOT EXISTS "quantity" integer DEFAULT 1 NOT NULL;
ALTER TABLE "exchanges" ADD COLUMN IF NOT EXISTS "notes" text;

CREATE TABLE IF NOT EXISTS "credit_notes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL REFERENCES "orders"("id"),
  "refund_id" uuid REFERENCES "refunds"("id"),
  "invoice_id" uuid REFERENCES "invoices"("id"),
  "credit_note_number" varchar(30) NOT NULL UNIQUE,
  "pdf_url" text,
  "amount" numeric(12, 2) NOT NULL,
  "tax_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
  "reason" text,
  "line_items" jsonb DEFAULT '[]' NOT NULL,
  "billing_details" jsonb DEFAULT '{}' NOT NULL,
  "gstin" varchar(15),
  "status" varchar(20) DEFAULT 'issued' NOT NULL,
  "issued_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_credit_notes_order" ON "credit_notes" ("order_id");
CREATE INDEX IF NOT EXISTS "idx_credit_notes_refund" ON "credit_notes" ("refund_id");

-- Backfill return numbers for existing rows
UPDATE "returns"
SET "return_number" = 'RET-' || substr(replace(id::text, '-', ''), 1, 10)
WHERE "return_number" IS NULL;
