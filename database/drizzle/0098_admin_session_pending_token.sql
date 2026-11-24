-- Admin session rotation that survives a lost refresh response (November 2026).
--
-- Until now a refresh retired the browser's credential the moment the server
-- answered. If that answer never arrived (the API restarting during a deploy,
-- a dropped connection, a tab closed mid-request) the browser kept a token the
-- server had already replaced; one minute later presenting it was treated as
-- theft and the administrator was signed out.
--
-- A refresh now parks the successor in next_token_hash and promotes it only
-- when the browser presents it. Both columns are nullable and additive: the
-- previous API build ignores them, so this migration is safe to run before or
-- after the code that uses it and needs no data change.

ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "next_token_hash" varchar(255);--> statement-breakpoint
ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "next_issued_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_admin_sessions_next_token" ON "admin_sessions" USING btree ("next_token_hash");
