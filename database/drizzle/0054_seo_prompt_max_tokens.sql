-- SEO meta prompts: raise max_tokens so Gemini thinking models cannot truncate JSON.
UPDATE "ai_prompt_versions" pv
SET
  "max_tokens" = GREATEST(COALESCE(pv."max_tokens", 0), 2048),
  "updated_at" = now()
FROM "ai_prompt_templates" t
WHERE pv."template_id" = t."id"
  AND t."slug" IN ('seo.product_meta', 'seo.page_meta')
  AND pv."status" IN ('production', 'draft', 'active');
