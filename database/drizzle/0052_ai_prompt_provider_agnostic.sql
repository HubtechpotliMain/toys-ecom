-- Prefer Gemini-compatible model on production SEO prompts when installs use Gemini only.
-- Also enable Gemini provider row; leave OpenAI enabled for dual-key setups.
UPDATE "ai_providers"
SET "is_enabled" = true, "updated_at" = now()
WHERE "code" = 'gemini';

UPDATE "ai_prompt_versions" v
SET
  "provider" = NULL,
  "model" = NULL,
  "updated_at" = now()
FROM "ai_prompt_templates" t
WHERE v."template_id" = t."id"
  AND t."slug" IN ('seo.product_meta', 'seo.page_meta', 'product.content')
  AND v."status" = 'production';
