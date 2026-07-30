-- Point seeded Gemini provider at current default model IDs (env still overrides at runtime).
UPDATE "ai_providers"
SET
  "default_model" = 'gemini-3.6-flash',
  "is_enabled" = true,
  "updated_at" = now()
WHERE "code" = 'gemini';
