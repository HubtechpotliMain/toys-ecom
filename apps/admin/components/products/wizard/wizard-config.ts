/**
 * Enterprise Product Wizard — configuration-driven rendering engine.
 * ZERO hardcoded product-specific fields (no RC/Soft Toy/STEM knowledge).
 * Fields, required markers, options, and groups come from:
 * Product Types · Attribute Sets · Templates · Brand Defaults · Catalog Rules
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
  'preview',
  'approval',
] as const;

export type WizardStepId = (typeof WIZARD_STEPS)[number];

export const WIZARD_STEP_LABELS: Record<WizardStepId, string> = {
  template: 'Template',
  basic: 'Basic',
  media: 'Media',
  attributes: 'Attributes',
  variants: 'Variants',
  pricing: 'Pricing',
  inventory: 'Inventory',
  content: 'Content',
  specifications: 'Specs',
  compliance: 'Compliance',
  gifting: 'Gifting',
  seo: 'SEO',
  preview: 'Preview',
  approval: 'Approval',
};

/** AI assistant actions available per step — still generic, not product-type-specific */
export const AI_ACTIONS_BY_STEP: Partial<Record<WizardStepId, Array<{ id: string; label: string }>>> = {
  media: [{ id: 'alt_text', label: 'Generate Alt Text' }],
  content: [
    { id: 'generate_complete', label: 'Generate Complete Product' },
    { id: 'description', label: 'Generate Description' },
    { id: 'highlights', label: 'Generate Highlights' },
    { id: 'faqs', label: 'Generate FAQ' },
  ],
  specifications: [{ id: 'specs', label: 'Suggest Specs' }],
  seo: [
    { id: 'seo', label: 'Generate SEO' },
    { id: 'improve_seo', label: 'Improve SEO' },
  ],
  attributes: [{ id: 'suggest_attributes', label: 'Suggest Attributes' }],
  basic: [{ id: 'improve_title', label: 'Improve Title' }],
};
