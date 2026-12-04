/**
 * Enterprise Product Wizard — configuration-driven rendering engine.
 * ZERO hardcoded product-specific fields.
 * One primary decision per step (catalog OS rule).
 */

export const WIZARD_STEPS = [
  'template',
  'basic',
  'media',
  'attributes',
  'variants',
  'pricing',
  'inventory',
  'content',
  'specifications',
  'compliance',
  'gifting',
  'seo',
  'discovery',
  'preview',
  'review',
  'approval',
] as const;

export type WizardStepId = (typeof WIZARD_STEPS)[number];

/** Employee-facing labels */
export const WIZARD_STEP_LABELS: Record<WizardStepId, string> = {
  template: 'Template',
  basic: 'Product Details',
  media: 'Photos & Videos',
  attributes: 'Features & Attributes',
  variants: 'Variants',
  pricing: 'Pricing',
  inventory: 'Inventory',
  content: 'Content',
  specifications: 'Technical Specifications',
  compliance: 'Safety & Legal',
  gifting: 'Gift Options',
  seo: 'Google & Search',
  discovery: 'Discovery',
  preview: 'Customer View',
  review: 'Review',
  approval: 'Publish',
};

/** One-liner under left nav */
export const WIZARD_STEP_HINTS: Record<WizardStepId, string> = {
  template: 'Start from a proven blueprint',
  basic: 'What is this product?',
  media: 'How should it look?',
  attributes: 'What features define it?',
  variants: 'What versions exist?',
  pricing: 'How much does it cost?',
  inventory: 'How many do we have?',
  content: 'Why should customers buy it?',
  specifications: 'What are the specs?',
  compliance: 'Is it compliant?',
  gifting: 'How is it gifted?',
  seo: 'How will customers find it?',
  discovery: 'Where should it be found?',
  preview: 'Does it look right?',
  review: 'Is everything correct?',
  approval: 'Is it ready for customers?',
};

/** Soft ETA minutes for “next section” heuristic */
export const WIZARD_STEP_ETA_MIN: Record<WizardStepId, number> = {
  template: 1,
  basic: 3,
  media: 2,
  attributes: 2,
  variants: 3,
  pricing: 2,
  inventory: 2,
  content: 3,
  specifications: 2,
  compliance: 2,
  gifting: 1,
  seo: 2,
  discovery: 2,
  preview: 1,
  review: 2,
  approval: 1,
};

export const WIZARD_NAV_GROUP = 'Product';

/**
 * AI assistant actions available per step.
 *
 * Content, specification, attribute and title actions were removed on
 * 23 Nov 2026 (codebase audit). Every one of them ran the same
 * "generate complete" job, which wrote straight to the live product with no
 * review, replaced the whole specification table and could invent safety or
 * warranty text. The server refuses that job unless
 * AI_PRODUCT_COMPLETE_LIVE_WRITES=true. SEO and alt text fill the form for
 * review before save, so they stay.
 *
 * "Write content with AI" (24 Nov 2026, Claude or OpenAI per AI Settings) brings content back the safe way:
 * it reads the saved product facts and photos, writes description, short
 * description, key features, FAQs and SEO INTO THE FORM, and saves nothing.
 * Staff read it, edit it and save it themselves. It never touches the
 * specification table, attributes, compliance or price.
 */
const CLAUDE_CONTENT = { id: 'claude_content', label: 'Write content with AI' };

export const AI_ACTIONS_BY_STEP: Partial<Record<WizardStepId, Array<{ id: string; label: string }>>> = {
  basic: [CLAUDE_CONTENT],
  media: [{ id: 'alt_text', label: 'Generate Alt Text' }, CLAUDE_CONTENT],
  attributes: [CLAUDE_CONTENT],
  content: [CLAUDE_CONTENT],
  specifications: [CLAUDE_CONTENT],
  compliance: [CLAUDE_CONTENT],
  seo: [
    CLAUDE_CONTENT,
    { id: 'seo', label: 'Generate All SEO' },
    { id: 'improve_seo', label: 'Improve SEO' },
  ],
};

/** Wizard AI actions that only fill the form or media for review (never a live write of content). */
export const REVIEWABLE_AI_ACTIONS = new Set(['alt_text', 'seo', 'improve_seo', 'claude_content']);

export function stepsForMode(hasProductId: boolean): WizardStepId[] {
  if (hasProductId) return WIZARD_STEPS.filter((s) => s !== 'template');
  return [...WIZARD_STEPS];
}

export function nextStepId(current: WizardStepId, hasProductId: boolean): WizardStepId | null {
  const list = stepsForMode(hasProductId);
  const i = list.indexOf(current);
  if (i < 0 || i >= list.length - 1) return null;
  return list[i + 1]!;
}

export function prevStepId(current: WizardStepId, hasProductId: boolean): WizardStepId | null {
  const list = stepsForMode(hasProductId);
  const i = list.indexOf(current);
  if (i <= 0) return null;
  return list[i - 1]!;
}
