-- Which AI provider wrote each draft (December 2026).
--
-- Admin AI content can now come from Claude or OpenAI (AI Settings). Drafts
-- record the provider so the review screens can show it. Every row written
-- before this migration came from Claude, the only provider that wrote
-- drafts until now; a row whose model id is an OpenAI one (legacy gateway
-- drafts) is marked openai instead.
--
-- Additive only: one nullable column, no default, no index. The column is
-- deliberately NOT in the Drizzle schema (drafts are tagged with a separate
-- UPDATE that tolerates its absence), so an API that predates this migration
-- and one that runs before it is applied both keep inserting drafts.
-- IF NOT EXISTS makes a repeat run harmless.
ALTER TABLE ai_generated_content ADD COLUMN IF NOT EXISTS provider varchar(20);
--> statement-breakpoint
UPDATE ai_generated_content
SET provider = CASE
  WHEN model ILIKE 'gpt-%' OR model ~* '^o[0-9]' OR model ILIKE 'chatgpt%' THEN 'openai'
  WHEN model ILIKE 'gemini%' THEN 'gemini'
  ELSE 'claude'
END
WHERE provider IS NULL;
