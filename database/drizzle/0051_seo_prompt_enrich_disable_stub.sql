-- Enrich product SEO prompt with brand, category, age, price. Disable stub as a live SEO path.
UPDATE "ai_providers"
SET "is_enabled" = false, "updated_at" = now()
WHERE "code" = 'stub';

UPDATE "ai_prompt_versions" v
SET
  "user_prompt_template" = E'You are an SEO assistant for Khilona Junction, a premium toy e-commerce store in India.\nGenerate UNIQUE, high-converting metadata for THIS specific product. Never use generic filler that could apply to any toy.\nRules:\n- Meta title: 50-60 characters; include distinctive product and brand words.\n- Meta description: 140-160 characters; specific benefits; soft CTA; Indian English.\n- No emojis. No ALL CAPS. No invented brands.\n\nProduct name: {{productName}}\nBrand: {{brandName}}\nCategory: {{categoryName}}\nAge group: {{ageGroup}}\nPrice (INR): {{priceInr}}\nSlug: {{slug}}\nShort description: {{shortDescription}}\nDescription: {{description}}\n\nReturn JSON with keys: meta_title, meta_description. Only include requested fields: {{fields}}.',
  "variables" = '["productName","brandName","categoryName","ageGroup","priceInr","slug","shortDescription","description","fields"]'::jsonb,
  "temperature" = 0.70,
  "updated_at" = now()
FROM "ai_prompt_templates" t
WHERE v."template_id" = t."id"
  AND t."slug" = 'seo.product_meta'
  AND v."status" = 'production';
