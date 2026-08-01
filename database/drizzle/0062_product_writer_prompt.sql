-- Seed product.writer prompt for Generate Complete Product (Phase B)
INSERT INTO "ai_prompt_templates" ("slug", "name", "module", "description", "status")
VALUES
  ('product.writer', 'Product Complete Writer', 'product', 'Full structured product content pack for PIM', 'active')
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "ai_prompt_versions" (
  "template_id", "version", "status", "system_prompt", "user_prompt_template",
  "variables", "temperature", "max_tokens", "model", "provider", "response_format", "notes"
)
SELECT t.id, 1, 'production', v.system_prompt, v.user_prompt_template,
  v.variables::jsonb, v.temperature, v.max_tokens, NULL, NULL, 'json', 'Phase B — complete product writer'
FROM "ai_prompt_templates" t
JOIN (
  VALUES
  (
    'product.writer',
    'You write structured toy product content for Indian parents. Warm, trustworthy, never hype. Output ONE compact JSON object only. No markdown fences.',
    E'Product: {{productName}}\nBrand: {{brandName}}\nCategory: {{categoryName}}\nType: {{productType}}\nAttributes: {{attributesJson}}\nSpecs: {{specsJson}}\nAge: {{ageGroup}}\nPrice INR: {{priceInr}}\nShort: {{shortDescription}}\nDescription: {{description}}\n\nReturn JSON with keys:\ntitle (string, ≤80 chars),\nsubtitle (string, ≤200 chars),\ndescription (string, 300-500 chars),\nsummary (string),\nkey_features (string[]),\nlearning_benefits (Array<{title,description}>),\nwhy_parents_love (string[]),\nsafety (string[]),\ncare (string[]),\nwhats_included (Array<{name,quantity?}>),\nwarranty (string),\nfaqs (Array<{question,answer}>),\nspecifications (Array<{key,value}>),\nsearch_keywords ({keywords,synonyms,hiddenKeywords}),\nseo ({metaTitle,metaDescription,ogTitle,ogDescription,focusKeyword})',
    '["productName","brandName","categoryName","productType","attributesJson","specsJson","ageGroup","priceInr","shortDescription","description","theme"]',
    0.30,
    8192
  )
) AS v(slug, system_prompt, user_prompt_template, variables, temperature, max_tokens)
  ON t.slug = v.slug
WHERE NOT EXISTS (
  SELECT 1 FROM "ai_prompt_versions" pv WHERE pv.template_id = t.id AND pv.status = 'production'
);
