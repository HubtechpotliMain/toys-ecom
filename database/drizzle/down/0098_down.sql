-- Reverses 0098_admin_session_pending_token.
-- Run only after the API has been rolled back to a build that does not read
-- these columns. Sessions whose successor token was issued but not yet used
-- keep working: their current token_hash is untouched.
DROP INDEX IF EXISTS "idx_admin_sessions_next_token";
ALTER TABLE "admin_sessions" DROP COLUMN IF EXISTS "next_issued_at";
ALTER TABLE "admin_sessions" DROP COLUMN IF EXISTS "next_token_hash";
