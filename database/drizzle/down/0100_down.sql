-- Reverses 0100: drops the draft provider column. Loses only the provider
-- labels; the drafts themselves are untouched. The API keeps working without
-- the column (tagDraftProvider stops tagging when it is missing).
ALTER TABLE ai_generated_content DROP COLUMN IF EXISTS provider;
