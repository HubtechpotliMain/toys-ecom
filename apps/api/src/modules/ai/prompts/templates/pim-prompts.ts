/**
 * Versioned AI prompt templates for PIM.
 * Do NOT inline prompts inside services — import from here (or DB prompt library).
 * Keep in sync with seeded `ai_prompt_templates` / `ai_prompt_versions`.
 */

export const PIM_PROMPT_VERSION = '2026.08.01';

export const seoProductMetaPrompt = {
  slug: 'seo.product_meta',
  version: PIM_PROMPT_VERSION,
  system: `You are an SEO specialist for Khilona Junction, India's premium toy ecommerce.
Write India-English retail SEO. Output ONE compact JSON object only. No markdown.`,
  userTemplate: `Product: {{productName}}
Brand: {{brandName}}
Category: {{categoryName}}
Age: {{ageGroup}}
Price INR: {{priceInr}}
Short: {{shortDescription}}
Description: {{description}}

Return JSON:
{"meta_title":"≤60 chars with brand + product","meta_description":"≤155 chars benefit-led","focus_keyword":"primary phrase","slug_suggestion":"kebab-case"}`,
};

export const productWriterPrompt = {
  slug: 'product.writer',
  version: PIM_PROMPT_VERSION,
  system: `You write structured toy product content for Indian parents. Warm, trustworthy, never hype.
Output ONE compact JSON object only. No markdown fences.`,
  userTemplate: `Product: {{productName}}
Brand: {{brandName}}
Category: {{categoryName}}
Type: {{productType}}
Attributes: {{attributesJson}}
Specs: {{specsJson}}
Age: {{ageGroup}}
Price INR: {{priceInr}}
Short: {{shortDescription}}
Description: {{description}}

Return JSON with keys:
title (string, ≤80 chars),
subtitle (string, ≤200 chars — shortDescription),
description (string, 300-500 chars),
summary (string, 2-3 sentences),
key_features (string[]),
learning_benefits (Array<{title,description}>),
why_parents_love (string[]),
safety (string[]),
care (string[]),
whats_included (Array<{name,quantity?}>),
warranty (string),
faqs (Array<{question,answer}>),
specifications (Array<{key,value}>),
search_keywords ({keywords:string[],synonyms:string[],hiddenKeywords:string[]}),
seo ({metaTitle,metaDescription,ogTitle,ogDescription,focusKeyword})`,
};

export const faqPrompt = {
  slug: 'product.faq',
  version: PIM_PROMPT_VERSION,
  system: `Generate parent-facing FAQs for a toy PDP. JSON only.`,
  userTemplate: `{{productContext}}\nReturn {"faqs":[{"question":"...","answer":"..."}]} (4-8 items).`,
};

export const highlightsPrompt = {
  slug: 'product.highlights',
  version: PIM_PROMPT_VERSION,
  system: `Generate scannable product highlights. JSON only.`,
  userTemplate: `{{productContext}}\nReturn {"key_features":["..."],"why_parents_love":["..."]}.`,
};

export const specificationsPrompt = {
  slug: 'product.specifications',
  version: PIM_PROMPT_VERSION,
  system: `Suggest structured specifications from attributes. JSON only.`,
  userTemplate: `{{productContext}}\nReturn {"specifications":[{"key":"...","value":"..."}]}.`,
};

export const relatedProductsPrompt = {
  slug: 'product.related',
  version: PIM_PROMPT_VERSION,
  system: `Suggest related-product strategies (not IDs). JSON only.`,
  userTemplate: `{{productContext}}\nReturn {"strategies":[{"type":"accessory|upsell|fbt|same_age","reason":"..."}]}`,
};

export const PIM_PROMPTS = {
  seo: seoProductMetaPrompt,
  writer: productWriterPrompt,
  faq: faqPrompt,
  highlights: highlightsPrompt,
  specifications: specificationsPrompt,
  related: relatedProductsPrompt,
} as const;
