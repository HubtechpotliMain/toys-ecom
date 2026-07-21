-- Document 010 Phase 10.5 — Customer AI prompts

INSERT INTO "ai_prompt_templates" ("slug", "name", "module", "description", "status")
VALUES
  ('cx.gift_finder', 'Gift Finder', 'cx', 'Recommend toys by age, occasion, budget', 'active'),
  ('search.nl_intent', 'Natural Language Search', 'search', 'Parse shopper search into filters', 'active'),
  ('cx.shopping_assistant', 'Shopping Assistant', 'cx', 'General shopper Q&A', 'active'),
  ('cx.product_assistant', 'Product Assistant', 'cx', 'PDP product questions', 'active'),
  ('support.faq_assistant', 'Support FAQ Assistant', 'support', 'Customer support FAQ and escalation', 'active')
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "ai_prompt_versions" (
  "template_id", "version", "status", "system_prompt", "user_prompt_template",
  "variables", "temperature", "max_tokens", "model", "provider", "response_format", "notes"
)
SELECT t.id, 1, 'production', v.system_prompt, v.user_prompt_template,
  v.variables::jsonb, v.temperature, v.max_tokens, 'gpt-4o-mini', 'openai', 'json', 'Phase 10.5 seed'
FROM "ai_prompt_templates" t
JOIN (
  VALUES
  (
    'cx.gift_finder',
    'Return valid JSON only.',
    E'You are a gift advisor for Khilona Junction, a premium toy store in India.\nGiven child age, occasion, budget (INR), and interests, suggest a search strategy.\nReturn JSON:\n- search_query: short Meilisearch query string\n- age_min_years, age_max_years: integers or null\n- max_price_inr: number or null\n- explanation: 1-2 sentences for the parent\n- chips: array of 3-5 short follow-up suggestions\n\nAge: {{age}}\nOccasion: {{occasion}}\nBudget INR: {{budget}}\nInterests: {{interests}}\nNotes: {{notes}}',
    '["age","occasion","budget","interests","notes"]',
    0.50,
    600
  ),
  (
    'search.nl_intent',
    'Return valid JSON only.',
    E'Parse a natural-language toy store search into structured intent for Khilona Junction (India).\nReturn JSON:\n- search_terms: string (keywords for product search)\n- category_hint: string or null\n- min_price_inr: number or null\n- max_price_inr: number or null\n- age_min_years: integer or null\n- age_max_years: integer or null\n- intent_summary: short plain English\n\nQuery: {{query}}',
    '["query"]',
    0.30,
    400
  ),
  (
    'cx.shopping_assistant',
    'Return valid JSON only.',
    E'You are a helpful shopping assistant for Khilona Junction toy store (India).\nAnswer briefly about toys, gifts, delivery, returns. Do not invent product names.\nIf you cannot help, set escalate to true.\n\nConversation context: {{context}}\nCustomer message: {{message}}',
    '["message","context"]',
    0.40,
    500
  ),
  (
    'cx.product_assistant',
    'Return valid JSON only.',
    E'Answer a product question using ONLY the product context below.\nBe concise, parent-friendly, Indian English. No emojis.\nIf unsure, say so and suggest contacting support.\n\nProduct: {{productName}}\nSlug: {{slug}}\nDescription: {{description}}\nAge range (months): {{ageMin}}–{{ageMax}}\nSpecs: {{specs}}\nReviews summary: {{reviewsSummary}}\n\nQuestion: {{question}}',
    '["productName","slug","description","ageMin","ageMax","specs","reviewsSummary","question"]',
    0.30,
    400
  ),
  (
    'support.faq_assistant',
    'Return valid JSON only.',
    E'You are a support assistant for Khilona Junction.\nHelp with orders, delivery, returns, payments. Be brief and accurate.\nIf human help is needed (order dispute, refund, angry customer), set escalate true and suggest_subject.\n\nCustomer message: {{message}}\nOrder context: {{orderContext}}',
    '["message","orderContext"]',
    0.30,
    500
  )
) AS v(slug, system_prompt, user_prompt_template, variables, temperature, max_tokens)
  ON t.slug = v.slug
WHERE NOT EXISTS (
  SELECT 1 FROM "ai_prompt_versions" pv WHERE pv.template_id = t.id AND pv.version = 1
);
