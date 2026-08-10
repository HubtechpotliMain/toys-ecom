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

/** AI assistant actions available per step */
export const AI_ACTIONS_BY_STEP: Partial<Record<WizardStepId, Array<{ id: string; label: string }>>> = {
  media: [{ id: 'alt_text', label: 'Generate Alt Text' }],
  content: [
    { id: 'generate_complete', label: 'Generate All Content' },
    { id: 'description', label: 'Generate Description' },
    { id: 'highlights', label: 'Generate Highlights' },
    { id: 'faqs', label: 'Generate FAQ' },
  ],
  specifications: [{ id: 'specs', label: 'Suggest Specs' }],
  seo: [
    { id: 'seo', label: 'Generate All SEO' },
    { id: 'improve_seo', label: 'Improve SEO' },
  ],
  attributes: [{ id: 'suggest_attributes', label: 'Suggest Attributes' }],
  basic: [{ id: 'improve_title', label: 'Improve Title' }],
};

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
