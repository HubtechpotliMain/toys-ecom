/**
 * Turns a Claude content pack into wizard form values.
 *
 * The pack is generated from the product's SAVED facts and photos. Nothing
 * here saves: the values are placed in the form, where staff read, edit and
 * save them like anything they typed themselves.
 */
export interface ClaudeContentPack {
  seo_title: string;
  meta_description: string;
  focus_keyword: string;
  short_description: string;
  description: string;
  key_features: Array<{ title: string; description: string }>;
  faqs: Array<{ question: string; answer: string }>;
  missing_facts: string[];
}

export interface ClaudeContentResult {
  pack: ClaudeContentPack;
  /** Fact-check flags per field: statements the product record does not support. */
  issues: Record<string, Array<{ kind: string; snippet: string; message: string }>>;
  costUsd: number;
  model: string;
}

export interface ClaudeFormValues {
  shortDescription: string;
  description: string;
  metaTitle: string;
  metaDescription: string;
  focusKeyword: string;
  /** One feature per line, the format the Content step edits. */
  keyFeatures: string;
  /** One "question|answer" per line, the format the Content step edits. */
  faqs: string;
}

const oneLine = (s: string) => s.replace(/\s*\n+\s*/g, ' ').replace(/\|/g, '/').trim();

export function claudePackToForm(pack: ClaudeContentPack): ClaudeFormValues {
  return {
    shortDescription: pack.short_description.trim().slice(0, 500),
    description: pack.description.trim(),
    metaTitle: pack.seo_title.trim().slice(0, 255),
    metaDescription: pack.meta_description.trim(),
    focusKeyword: pack.focus_keyword.trim().slice(0, 160),
    keyFeatures: pack.key_features
      .filter((f) => f.title?.trim() || f.description?.trim())
      .map((f) => (f.title?.trim() && f.description?.trim() ? `${oneLine(f.title)}: ${oneLine(f.description)}` : oneLine(f.title || f.description)))
      .join('\n'),
    faqs: pack.faqs
      .filter((f) => f.question?.trim() && f.answer?.trim())
      .map((f) => `${oneLine(f.question)}|${oneLine(f.answer)}`)
      .join('\n'),
  };
}

const FIELD_LABEL: Record<string, string> = {
  seo_title: 'SEO title',
  meta_description: 'meta description',
  short_description: 'short description',
  description: 'description',
  key_features: 'key features',
  faqs: 'FAQs',
};

const FACT_LABEL: Record<string, string> = {
  age_range: 'age range',
  material: 'material',
  dimensions: 'dimensions',
  weight: 'weight',
  brand: 'brand',
  battery: 'battery details',
  warranty: 'warranty',
  country_of_origin: 'country of origin',
  manufacturer: 'manufacturer',
  whats_included: "what's in the box",
  box_contents: "what's in the box",
  photos_do_not_match_product: 'photos that show this product (the current ones look like a different item)',
};

/** Plain-language notes for staff: what to double-check, and which facts would make the listing better. */
export function claudeReviewNotes(result: ClaudeContentResult): { warnings: string[]; missingFacts: string[] } {
  const warnings: string[] = [];
  for (const [field, list] of Object.entries(result.issues ?? {})) {
    for (const issue of list) warnings.push(`${FIELD_LABEL[field] ?? field}: ${issue.message}`);
  }
  const missingFacts = [...new Set((result.pack.missing_facts ?? []).map((f) => FACT_LABEL[f] ?? f.replace(/_/g, ' ')))];
  return { warnings, missingFacts };
}

export function claudeSuccessMessage(result: ClaudeContentResult): string {
  const { warnings, missingFacts } = claudeReviewNotes(result);
  const parts = ['Content written into the form: description, short description, key features, FAQs and SEO. Read it, edit it, then save.'];
  if (warnings.length) parts.push(`Check ${warnings.length} flagged statement${warnings.length === 1 ? '' : 's'}: ${warnings.slice(0, 3).join(' · ')}${warnings.length > 3 ? ' …' : ''}`);
  if (missingFacts.length) parts.push(`Add these facts for a stronger listing: ${missingFacts.slice(0, 6).join(', ')}.`);
  return parts.join(' ');
}
