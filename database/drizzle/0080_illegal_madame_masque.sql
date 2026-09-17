CREATE TABLE IF NOT EXISTS "admin_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_user_id" uuid NOT NULL,
	"email" varchar(255) NOT NULL,
	"token_hash" varchar(255) NOT NULL,
	"invited_by" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_invitations_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "admin_password_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_user_id" uuid NOT NULL,
	"password_hash" varchar(255) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "admin_password_resets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_user_id" uuid NOT NULL,
	"token_hash" varchar(255) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"initiated_by" uuid,
	"request_ip" varchar(45),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_password_resets_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "admin_recovery_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_user_id" uuid NOT NULL,
	"code_hash" varchar(255) NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "shiprocket_webhook_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payload_hash" varchar(64) NOT NULL,
	"awb_code" varchar(50),
	"event_type" varchar(100),
	"processed" boolean DEFAULT false NOT NULL,
	"processed_at" timestamp with time zone,
	"raw_payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shiprocket_webhook_events_payload_hash_unique" UNIQUE("payload_hash")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "content_section_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"section_id" uuid NOT NULL,
	"title" varchar(255),
	"subtitle" varchar(500),
	"badge" varchar(100),
	"image_url" text,
	"mobile_image_url" text,
	"image_asset_id" uuid,
	"mobile_image_asset_id" uuid,
	"destination_type" varchar(30),
	"destination_id" uuid,
	"custom_url" text,
	"open_in_new_tab" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "content_sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"type" varchar(64) NOT NULL,
	"title" varchar(255),
	"subtitle" varchar(500),
	"description" text,
	"placement" varchar(64) DEFAULT 'homepage' NOT NULL,
	"status" varchar(30) DEFAULT 'draft' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"start_at" timestamp with time zone,
	"end_at" timestamp with time zone,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"background_style" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "device_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"expo_push_token" varchar(255) NOT NULL,
	"platform" varchar(16) NOT NULL,
	"device_id" varchar(255),
	"app_version" varchar(32),
	"locale" varchar(16),
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "device_tokens_expo_push_token_unique" UNIQUE("expo_push_token")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "performance_client_errors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fingerprint" varchar(64) NOT NULL,
	"message" varchar(500) NOT NULL,
	"source" varchar(40) DEFAULT 'window' NOT NULL,
	"path" varchar(255),
	"digest" varchar(64),
	"stack" text,
	"user_agent" varchar(255),
	"captured_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX IF EXISTS "uq_product_media_role";--> statement-breakpoint
ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "prev_token_hash" varchar(255);--> statement-breakpoint
ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "rotated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "client_name" varchar(80);--> statement-breakpoint
ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "client_os" varchar(80);--> statement-breakpoint
ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "device_label" varchar(120);--> statement-breakpoint
ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "last_activity_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "mfa_verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "step_up_verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "revoke_reason" varchar(64);--> statement-breakpoint
ALTER TABLE "admin_users" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "admin_users" ADD COLUMN IF NOT EXISTS "two_factor_status" varchar(20) DEFAULT 'required' NOT NULL;--> statement-breakpoint
ALTER TABLE "admin_users" ADD COLUMN IF NOT EXISTS "totp_secret" text;--> statement-breakpoint
ALTER TABLE "admin_users" ADD COLUMN IF NOT EXISTS "totp_enrolled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "admin_users" ADD COLUMN IF NOT EXISTS "password_changed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "admin_users" ADD COLUMN IF NOT EXISTS "security_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "otp_codes" ADD COLUMN IF NOT EXISTS "consumed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "otp_codes" ADD COLUMN IF NOT EXISTS "max_attempts" integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE "otp_codes" ADD COLUMN IF NOT EXISTS "last_sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "otp_codes" ADD COLUMN IF NOT EXISTS "provider_message_id" varchar(255);--> statement-breakpoint
ALTER TABLE "otp_codes" ADD COLUMN IF NOT EXISTS "request_ip" varchar(45);--> statement-breakpoint
ALTER TABLE "otp_codes" ADD COLUMN IF NOT EXISTS "user_agent" varchar(255);--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD COLUMN IF NOT EXISTS "rotated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "transport" varchar(10) DEFAULT 'cookie' NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "client_platform" varchar(16);--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "app_version" varchar(32);--> statement-breakpoint
ALTER TABLE "customer_preferences" ADD COLUMN IF NOT EXISTS "marketing_push" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "stock_committed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "stock_restored_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shiprocket_orders" ADD COLUMN IF NOT EXISTS "invoice_url" text;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "published_title" varchar(255);--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "published_content" text;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "published_blocks" jsonb;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "published_excerpt" text;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "published_cover_image_url" text;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "published_meta_title" varchar(255);--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "published_meta_description" text;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "has_unpublished_changes" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "actor_email" varchar(255);--> statement-breakpoint
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "actor_role" varchar(50);--> statement-breakpoint
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "target_admin_id" uuid;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "request_id" varchar(64);--> statement-breakpoint
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "session_id" uuid;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "outcome" varchar(16) DEFAULT 'success' NOT NULL;--> statement-breakpoint
ALTER TABLE "admin_invitations" ADD CONSTRAINT "admin_invitations_admin_user_id_admin_users_id_fk" FOREIGN KEY ("admin_user_id") REFERENCES "public"."admin_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_invitations" ADD CONSTRAINT "admin_invitations_invited_by_admin_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_password_history" ADD CONSTRAINT "admin_password_history_admin_user_id_admin_users_id_fk" FOREIGN KEY ("admin_user_id") REFERENCES "public"."admin_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_password_resets" ADD CONSTRAINT "admin_password_resets_admin_user_id_admin_users_id_fk" FOREIGN KEY ("admin_user_id") REFERENCES "public"."admin_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_password_resets" ADD CONSTRAINT "admin_password_resets_initiated_by_admin_users_id_fk" FOREIGN KEY ("initiated_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_recovery_codes" ADD CONSTRAINT "admin_recovery_codes_admin_user_id_admin_users_id_fk" FOREIGN KEY ("admin_user_id") REFERENCES "public"."admin_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_section_items" ADD CONSTRAINT "content_section_items_section_id_content_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."content_sections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_tokens" ADD CONSTRAINT "device_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_admin_invitations_admin" ON "admin_invitations" USING btree ("admin_user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_admin_invitations_email" ON "admin_invitations" USING btree ("email");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_admin_password_history_admin" ON "admin_password_history" USING btree ("admin_user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_admin_password_resets_admin" ON "admin_password_resets" USING btree ("admin_user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_admin_recovery_codes_admin" ON "admin_recovery_codes" USING btree ("admin_user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_sr_webhook_events_awb" ON "shiprocket_webhook_events" USING btree ("awb_code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_sr_webhook_events_created" ON "shiprocket_webhook_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_content_section_items_section_order" ON "content_section_items" USING btree ("section_id","sort_order");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_content_section_items_active" ON "content_section_items" USING btree ("section_id","is_active");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_content_section_items_dest" ON "content_section_items" USING btree ("destination_type","destination_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_content_sections_slug" ON "content_sections" USING btree ("slug") WHERE deleted_at IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_content_sections_placement_status" ON "content_sections" USING btree ("placement","status","sort_order");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_content_sections_type" ON "content_sections" USING btree ("type");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_content_sections_schedule" ON "content_sections" USING btree ("start_at","end_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_device_tokens_user" ON "device_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_device_tokens_device" ON "device_tokens" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_perf_client_errors_captured" ON "performance_client_errors" USING btree ("captured_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_perf_client_errors_fingerprint" ON "performance_client_errors" USING btree ("fingerprint","captured_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_admin_sessions_prev_token" ON "admin_sessions" USING btree ("prev_token_hash");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_admin_users_status" ON "admin_users" USING btree ("status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_sessions_refresh_token" ON "sessions" USING btree ("refresh_token_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_recently_viewed_product" ON "recently_viewed" USING btree ("product_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_recently_viewed_user_product" ON "recently_viewed" USING btree ("user_id","product_id") WHERE user_id IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_recently_viewed_guest_product" ON "recently_viewed" USING btree ("guest_id","product_id") WHERE guest_id IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_recently_viewed_user_recent" ON "recently_viewed" USING btree ("user_id","viewed_at" DESC NULLS LAST) WHERE user_id IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_recently_viewed_guest_recent" ON "recently_viewed" USING btree ("guest_id","viewed_at" DESC NULLS LAST) WHERE guest_id IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_recently_viewed_viewed_at" ON "recently_viewed" USING btree ("viewed_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_locations_location" ON "inventory_locations" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_reserved_stock_warehouse" ON "reserved_stock" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_cart_items_variant" ON "cart_items" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_wishlist_items_variant" ON "wishlist_items" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_refunds_payment" ON "refunds" USING btree ("payment_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_announcement_items_live_message" ON "announcement_items" USING btree (lower(btrim("message"))) WHERE deleted_at IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_audit_logs_action" ON "audit_logs" USING btree ("action");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_audit_logs_target" ON "audit_logs" USING btree ("target_admin_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_media_processing_jobs_asset" ON "media_processing_jobs" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_product_media_variant" ON "product_media" USING btree ("variant_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_product_media_role" ON "product_media" USING btree ("product_id","asset_id","role","variant_id");