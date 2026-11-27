-- Manual courier shipments (November 2026).
--
-- Staff book every parcel by hand on the courier partner's own seller panel
-- (Amazon Shipping today; Delhivery, DTDC, Blue Dart, India Post possible) and
-- record each status change. A manual booking is a courier_shipments row with
-- provider = 'manual'; this migration adds what it carries beyond that row.
--
-- Additive only, as in 0093: new tables and indexes, no new columns on existing
-- tables. An API instance that predates this migration never reads these
-- tables, so it keeps working on the new schema during a rolling deploy, and
-- rolling the API back needs no down migration. Every statement is
-- IF NOT EXISTS so a partial earlier run, or a hand-applied copy, is harmless.

CREATE TABLE IF NOT EXISTS "manual_shipment_details" (
	"shipment_id" uuid PRIMARY KEY NOT NULL REFERENCES "courier_shipments"("id") ON DELETE CASCADE,
	"partner_key" varchar(40) NOT NULL,
	"tracking_url" varchar(500),
	"booked_at" timestamp with time zone NOT NULL,
	"expected_pickup_on" date,
	"expected_delivery_on" date,
	"partner_reference" varchar(120),
	"internal_note" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_manual_shipment_tracking_url_https" CHECK ("tracking_url" IS NULL OR "tracking_url" LIKE 'https://%'),
	CONSTRAINT "ck_manual_shipment_booked_at_sane" CHECK ("booked_at" >= TIMESTAMPTZ '2024-01-01 00:00:00+00'),
	CONSTRAINT "ck_manual_shipment_delivery_after_booking" CHECK ("expected_delivery_on" IS NULL OR "expected_delivery_on" >= ("booked_at" AT TIME ZONE 'Asia/Kolkata')::date),
	CONSTRAINT "ck_manual_shipment_pickup_after_booking" CHECK ("expected_pickup_on" IS NULL OR "expected_pickup_on" >= ("booked_at" AT TIME ZONE 'Asia/Kolkata')::date)
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_manual_shipment_details_partner" ON "manual_shipment_details" USING btree ("partner_key");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "order_holds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
	"reason_code" varchar(40) NOT NULL,
	"customer_message" varchar(300),
	"internal_note" text,
	"placed_by" uuid,
	"placed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"released_by" uuid,
	"released_at" timestamp with time zone,
	"release_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_order_holds_reason" CHECK ("reason_code" IN ('payment_issue', 'address_issue', 'customer_unreachable', 'stock_issue', 'suspected_fraud', 'other')),
	CONSTRAINT "ck_order_holds_release_note" CHECK ("released_at" IS NULL OR length(coalesce("release_note", '')) > 0)
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_order_holds_active" ON "order_holds" USING btree ("order_id") WHERE released_at IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_order_holds_order" ON "order_holds" USING btree ("order_id", "placed_at");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "idempotency_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" varchar(100) NOT NULL,
	"admin_id" uuid NOT NULL,
	"route" varchar(120) NOT NULL,
	"request_hash" varchar(64) NOT NULL,
	"response_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_idempotency_keys_admin_key" ON "idempotency_keys" USING btree ("admin_id", "key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_idempotency_keys_created" ON "idempotency_keys" USING btree ("created_at");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "shipment_notification_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
	"shipment_id" uuid NOT NULL REFERENCES "courier_shipments"("id") ON DELETE CASCADE,
	"event_id" uuid REFERENCES "courier_tracking_events"("id") ON DELETE SET NULL,
	"kind" varchar(30) NOT NULL,
	"dedupe_key" varchar(200) NOT NULL,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"last_error" text,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shipment_notification_outbox_dedupe_key_unique" UNIQUE("dedupe_key")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_shipment_outbox_status" ON "shipment_notification_outbox" USING btree ("status", "created_at");--> statement-breakpoint

-- New indexes on courier_shipments (no new columns). No provider='manual' row
-- exists before this release, so the partial unique index cannot fail to build.
CREATE INDEX IF NOT EXISTS "idx_courier_shipments_provider_status_tracked" ON "courier_shipments" USING btree ("provider", "status", "last_tracked_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_courier_shipments_manual_live_awb" ON "courier_shipments" USING btree (upper("tracking_id")) WHERE provider = 'manual' AND status NOT IN ('CANCELLED', 'FAILED') AND tracking_id IS NOT NULL;--> statement-breakpoint

-- Permissions. orders:manual_ship → admin and super_admin only;
-- orders:shipment_correct and orders:cod_verify → super_admin only.
-- Each grant is its own block so one missing role can never roll back the rest
-- (and with it the whole boot-time migration).
INSERT INTO "admin_permissions" ("name", "description", "module")
VALUES
	('orders:manual_ship', 'Record manual courier bookings and status updates', 'orders'),
	('orders:shipment_correct', 'Correct or undo manual shipment events after the undo window', 'orders'),
	('orders:cod_verify', 'Confirm a COD order after a verification call', 'orders')
ON CONFLICT ("name") DO NOTHING;--> statement-breakpoint
DO $$ BEGIN
	INSERT INTO "admin_role_permissions" ("role_id", "permission_id")
	SELECT r."id", p."id" FROM "admin_roles" r, "admin_permissions" p
	WHERE r."name" IN ('admin', 'super_admin') AND p."name" = 'orders:manual_ship'
	ON CONFLICT DO NOTHING;
EXCEPTION WHEN OTHERS THEN RAISE WARNING '0099: orders:manual_ship grant skipped: %', SQLERRM;
END $$;--> statement-breakpoint
DO $$ BEGIN
	INSERT INTO "admin_role_permissions" ("role_id", "permission_id")
	SELECT r."id", p."id" FROM "admin_roles" r, "admin_permissions" p
	WHERE r."name" = 'super_admin' AND p."name" IN ('orders:shipment_correct', 'orders:cod_verify')
	ON CONFLICT DO NOTHING;
EXCEPTION WHEN OTHERS THEN RAISE WARNING '0099: super_admin grants skipped: %', SQLERRM;
END $$;
