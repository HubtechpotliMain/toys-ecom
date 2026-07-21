-- Document 010 Phase 10.1 — AI Platform Foundation

CREATE TABLE IF NOT EXISTS "ai_providers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "code" varchar(40) NOT NULL UNIQUE,
  "name" varchar(100) NOT NULL,
  "priority" integer DEFAULT 100 NOT NULL,
  "is_enabled" boolean DEFAULT true NOT NULL,
  "is_default" boolean DEFAULT false NOT NULL,
  "default_model" varchar(100),
  "config" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "ai_prompt_templates" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" varchar(100) NOT NULL UNIQUE,
  "name" varchar(150) NOT NULL,
  "module" varchar(50) NOT NULL,
  "description" text,
  "status" varchar(20) DEFAULT 'active' NOT NULL,
  "created_by" uuid,
  "updated_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_ai_prompt_templates_module" ON "ai_prompt_templates" ("module");
CREATE INDEX IF NOT EXISTS "idx_ai_prompt_templates_status" ON "ai_prompt_templates" ("status");

CREATE TABLE IF NOT EXISTS "ai_prompt_versions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "template_id" uuid NOT NULL REFERENCES "ai_prompt_templates"("id") ON DELETE CASCADE,
  "version" integer NOT NULL,
  "status" varchar(20) DEFAULT 'draft' NOT NULL,
  "system_prompt" text NOT NULL,
  "user_prompt_template" text NOT NULL,
  "variables" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "temperature" numeric(3, 2) DEFAULT '0.40' NOT NULL,
  "max_tokens" integer DEFAULT 1024,
  "model" varchar(100),
  "provider" varchar(40),
  "response_format" varchar(20) DEFAULT 'json' NOT NULL,
  "created_by" uuid,
  "notes" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  UNIQUE("template_id", "version")
);

CREATE INDEX IF NOT EXISTS "idx_ai_prompt_versions_template" ON "ai_prompt_versions" ("template_id", "status");

CREATE TABLE IF NOT EXISTS "ai_request_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "correlation_id" varchar(64) NOT NULL,
  "module" varchar(50) NOT NULL,
  "feature" varchar(80) NOT NULL,
  "prompt_template_id" uuid REFERENCES "ai_prompt_templates"("id"),
  "prompt_version_id" uuid REFERENCES "ai_prompt_versions"("id"),
  "prompt_slug" varchar(100),
  "prompt_version" integer,
  "provider" varchar(40) NOT NULL,
  "model" varchar(100),
  "status" varchar(20) NOT NULL,
  "latency_ms" integer,
  "prompt_tokens" integer,
  "completion_tokens" integer,
  "total_tokens" integer,
  "estimated_cost" numeric(12, 6),
  "cache_hit" boolean DEFAULT false NOT NULL,
  "request_hash" varchar(64),
  "sanitized_request" text,
  "response" text,
  "error" text,
  "user_id" uuid,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_ai_request_logs_created" ON "ai_request_logs" ("created_at");
CREATE INDEX IF NOT EXISTS "idx_ai_request_logs_module" ON "ai_request_logs" ("module", "created_at");
CREATE INDEX IF NOT EXISTS "idx_ai_request_logs_provider" ON "ai_request_logs" ("provider", "created_at");
CREATE INDEX IF NOT EXISTS "idx_ai_request_logs_correlation" ON "ai_request_logs" ("correlation_id");
CREATE INDEX IF NOT EXISTS "idx_ai_request_logs_status" ON "ai_request_logs" ("status");

ALTER TABLE "ai_prompt_history" ADD COLUMN IF NOT EXISTS "correlation_id" varchar(64);
ALTER TABLE "ai_prompt_history" ADD COLUMN IF NOT EXISTS "provider" varchar(40);
ALTER TABLE "ai_prompt_history" ADD COLUMN IF NOT EXISTS "module" varchar(50);
ALTER TABLE "ai_prompt_history" ADD COLUMN IF NOT EXISTS "feature" varchar(80);
ALTER TABLE "ai_prompt_history" ADD COLUMN IF NOT EXISTS "latency_ms" integer;
ALTER TABLE "ai_prompt_history" ADD COLUMN IF NOT EXISTS "user_id" uuid;
ALTER TABLE "ai_prompt_history" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'success';

-- Default providers
INSERT INTO "ai_providers" ("code", "name", "priority", "is_enabled", "is_default", "default_model")
VALUES
  ('openai', 'OpenAI', 10, true, true, 'gpt-4o-mini'),
  ('stub', 'Stub (offline)', 1000, true, false, 'stub-v1'),
  ('gemini', 'Google Gemini', 20, false, false, 'gemini-2.0-flash'),
  ('claude', 'Anthropic Claude', 30, false, false, 'claude-sonnet-4-20250514'),
  ('deepseek', 'DeepSeek', 40, false, false, 'deepseek-chat'),
  ('openrouter', 'OpenRouter', 50, false, false, 'openrouter/auto')
ON CONFLICT ("code") DO NOTHING;

-- Seed core prompts (production v1)
INSERT INTO "ai_prompt_templates" ("slug", "name", "module", "description", "status")
VALUES
  ('seo.product_meta', 'Product SEO Meta', 'seo', 'Meta title and description for products', 'active'),
  ('product.content', 'Product Content Pack', 'product', 'Name, descriptions, tags', 'active'),
  ('product.image_alt', 'Product Image Alt Text', 'product', 'Alt text for product images', 'active'),
  ('media.asset_metadata', 'Media Asset Metadata', 'media', 'Alt, caption, tags, SEO filename for DAM', 'active')
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "ai_prompt_versions" (
  "template_id", "version", "status", "system_prompt", "user_prompt_template",
  "variables", "temperature", "max_tokens", "model", "provider", "response_format", "notes"
)
SELECT t.id, 1, 'production', v.system_prompt, v.user_prompt_template,
  v.variables::jsonb, v.temperature, v.max_tokens, 'gpt-4o-mini', 'openai', 'json', 'Phase 10.1 seed'
FROM "ai_prompt_templates" t
JOIN (
  VALUES
  (
    'seo.product_meta',
    'Return valid JSON only.',
    E'You are an SEO assistant for a premium toy e-commerce store in India.\nGenerate concise, high-converting metadata for the given product.\nRules:\n- Meta title: <= 60 characters.\n- Meta description: <= 160 characters.\n- No emojis. No excessive punctuation. No ALL CAPS.\n- Use simple Indian English; avoid buzzwords.\n\nProduct name: {{productName}}\nSlug: {{slug}}\nShort description: {{shortDescription}}\nDescription: {{description}}\n\nReturn JSON with keys: meta_title, meta_description. Only include requested fields: {{fields}}.',
    '["productName","slug","shortDescription","description","fields"]',
    0.40,
    512
  ),
  (
    'product.content',
    'Return valid JSON only.',
    E'You are a product content writer for a premium toy e-commerce store in India.\nGenerate accurate, parent-friendly product content.\nRules:\n- No emojis.\n- Avoid hype; be clear and specific.\n- Short description <= 500 chars.\n- Product tags: 5 to 12 tags, lowercase, comma-separated, no duplicates.\n\nProduct name: {{productName}}\nSlug: {{slug}}\nShort description: {{shortDescription}}\nDescription: {{description}}\n\nReturn JSON only with keys: name, short_description, description, product_tags. Only include requested fields: {{fields}}.',
    '["productName","slug","shortDescription","description","fields"]',
    0.40,
    1200
  ),
  (
    'product.image_alt',
    'Return valid JSON only.',
    E'Generate concise, descriptive alt text for a product image for an e-commerce store.\nRules:\n- <= 125 characters.\n- Describe what is visible; avoid keyword stuffing.\n- No emojis; no quotes; no ending period.\n\nProduct: {{productName}}\nSlug: {{slug}}\nReturn JSON with key: alt_text',
    '["productName","slug"]',
    0.30,
    256
  ),
  (
    'media.asset_metadata',
    'Return valid JSON only.',
    E'You are a digital asset management assistant for Khilona Junction, a premium toy e-commerce store in India.\nAnalyze the image context based on filename and metadata. Generate helpful media metadata.\nRules:\n- alt_text: <= 125 chars, descriptive, no keyword stuffing, no ending period\n- caption: <= 200 chars, engaging but factual\n- seo_filename: lowercase, hyphen-separated, no extension, <= 80 chars\n- tags: 5-10 relevant tags, lowercase\n- accessibility_description: <= 250 chars, detailed for screen readers\n\nFilename: {{filename}}\nOriginal filename: {{originalFilename}}\nMIME type: {{mimeType}}\nDimensions: {{dimensions}}\n\nReturn JSON with only these keys: {{fields}}\nFor tags return an array of strings.',
    '["filename","originalFilename","mimeType","dimensions","fields"]',
    0.30,
    800
  )
) AS v(slug, system_prompt, user_prompt_template, variables, temperature, max_tokens)
  ON t.slug = v.slug
WHERE NOT EXISTS (
  SELECT 1 FROM "ai_prompt_versions" pv WHERE pv.template_id = t.id AND pv.version = 1
);
