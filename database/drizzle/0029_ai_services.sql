-- Document 010 Phase 10.4 — AI Services (marketing, translation, page SEO prompts)

INSERT INTO "ai_prompt_templates" ("slug", "name", "module", "description", "status")
VALUES
  ('seo.page_meta', 'Page SEO Meta', 'seo', 'Meta title and description for CMS/category pages', 'active'),
  ('marketing.campaign_copy', 'Campaign Copy', 'marketing', 'Headline, body, CTA for campaigns', 'active'),
  ('marketing.email_copy', 'Email Copy', 'marketing', 'Subject, preheader, body for email', 'active'),
  ('translation.locale', 'Locale Translation', 'translation', 'Translate text between locales', 'active')
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "ai_prompt_versions" (
  "template_id", "version", "status", "system_prompt", "user_prompt_template",
  "variables", "temperature", "max_tokens", "model", "provider", "response_format", "notes"
)
SELECT t.id, 1, 'production', v.system_prompt, v.user_prompt_template,
  v.variables::jsonb, v.temperature, v.max_tokens, 'gpt-4o-mini', 'openai', 'json', 'Phase 10.4 seed'
FROM "ai_prompt_templates" t
JOIN (
  VALUES
  (
    'seo.page_meta',
    'Return valid JSON only.',
    E'You are an SEO assistant for Khilona Junction, a premium toy e-commerce store in India.\nGenerate metadata for a {{pageType}} page.\nRules:\n- Meta title: <= 60 characters\n- Meta description: <= 160 characters\n- Indian English, no emojis\n\nPage title: {{title}}\nPath: {{path}}\nDescription: {{description}}\n\nReturn JSON with keys meta_title, meta_description. Only include: {{fields}}',
    '["pageType","title","path","description","fields"]',
    0.40,
    512
  ),
  (
    'marketing.campaign_copy',
    'Return valid JSON only.',
    E'You write marketing copy for Khilona Junction (premium toys, India).\nCampaign: {{campaignName}}\nAudience: {{audience}}\nTone: {{tone}}\nChannel: {{channel}}\nProducts: {{productNames}}\n\nReturn JSON only with keys: headline, body, cta. Include only: {{fields}}.\nHeadline <= 80 chars. Body <= 400 chars. CTA <= 40 chars.',
    '["campaignName","audience","tone","channel","productNames","fields"]',
    0.50,
    800
  ),
  (
    'marketing.email_copy',
    'Return valid JSON only.',
    E'You write email marketing for Khilona Junction.\nSubject hint: {{subjectHint}}\nAudience: {{audience}}\nProducts: {{productNames}}\n\nReturn JSON with keys: subject, preheader, body. Include only: {{fields}}.\nSubject <= 60 chars. Preheader <= 100 chars.',
    '["subjectHint","audience","productNames","fields"]',
    0.50,
    900
  ),
  (
    'translation.locale',
    'Return valid JSON only.',
    E'You are a professional translator for an Indian e-commerce toy store.\nTranslate from {{sourceLocale}} to {{targetLocale}}.\nContent type: {{contentType}}\nPreserve brand names. Use natural local phrasing.\n\nText:\n{{text}}\n\nReturn JSON: { "translated_text": "..." }',
    '["text","sourceLocale","targetLocale","contentType"]',
    0.30,
    2000
  )
) AS v(slug, system_prompt, user_prompt_template, variables, temperature, max_tokens)
  ON t.slug = v.slug
WHERE NOT EXISTS (
  SELECT 1 FROM "ai_prompt_versions" pv WHERE pv.template_id = t.id AND pv.version = 1
);
