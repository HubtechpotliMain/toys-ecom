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
  why_parents_love?: string[];
  learning_benefits?: string[];
  skills?: string[];
  safety?: string[];
  care?: string[];
  box_contents?: string[];
  specifications?: Array<{ name: string; value: string; basis: string }>;
  missing_facts: string[];
}

export interface SpecRowLike {
  key: string;
  value: string;
  sortOrder: number;
  group?: string;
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
  /** The other Content step sections, one item per line. Only sections Claude could fill are present. */
  sections: Record<string, string>;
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
    sections: Object.fromEntries(
      (
        [
          ['why_parents_love', pack.why_parents_love],
          ['learning_benefits', pack.learning_benefits],
          ['skills', pack.skills],
          ['safety', pack.safety],
          ['care', pack.care],
          ['box_contents', pack.box_contents],
        ] as Array<[string, string[] | undefined]>
      )
        .map(([section, items]) => [section, (items ?? []).map(oneLine).filter(Boolean).join('\n')] as const)
        .filter(([, text]) => text),
    ),
  };
}

const specKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

/**
 * Adds Claude's suggested specification rows to the table. A row staff already
 * entered is never changed or duplicated: suggestions only fill gaps.
 */
export function mergeSuggestedSpecs(
  existing: SpecRowLike[],
  suggested: ClaudeContentPack['specifications'],
): { rows: SpecRowLike[]; added: number } {
  const filled = existing.filter((r) => (r.key ?? '').trim());
  const have = new Set(filled.map((r) => specKey(r.key)));
  const rows = [...filled];
  let added = 0;
  for (const s of suggested ?? []) {
    const name = oneLine(s.name ?? '');
    const value = oneLine(s.value ?? '');
    if (!name || !value || have.has(specKey(name))) continue;
    have.add(specKey(name));
    rows.push({ key: name, value, sortOrder: rows.length, group: '' });
    added += 1;
  }
  return { rows: rows.map((r, i) => ({ ...r, sortOrder: i })), added };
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
  const sectionCount = Object.keys(claudePackToForm(result.pack).sections).length;
  const specCount = (result.pack.specifications ?? []).filter((s) => s.name?.trim() && s.value?.trim()).length;
  const parts = [
    `Content written into the form: description, short description, key features, FAQs, SEO${sectionCount ? `, ${sectionCount} more content section${sectionCount === 1 ? '' : 's'}` : ''}${specCount ? ` and ${specCount} suggested specification row${specCount === 1 ? '' : 's'}` : ''}. Nothing is saved yet: go through Basic, Content, Specifications and SEO, read and edit, and press Continue or Save on each.`,
  ];
  if (warnings.length) parts.push(`Check ${warnings.length} flagged statement${warnings.length === 1 ? '' : 's'}: ${warnings.slice(0, 3).join(' · ')}${warnings.length > 3 ? ' …' : ''}`);
  if (missingFacts.length) parts.push(`Type these into "Facts from the box" and run again for a fuller listing: ${missingFacts.slice(0, 8).join(', ')}.`);
  return parts.join(' ');
}
