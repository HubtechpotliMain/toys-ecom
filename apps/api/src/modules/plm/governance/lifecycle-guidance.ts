/**
 * Product lifecycle guidance — "what do I click next?" — derived purely from
 * the rules the API already enforces:
 *
 *   ProductQualityService.evaluate  → mandatory checklist (name, description,
 *                                     images, variants, pricing, inventory, category)
 *   ProductValidationService        → critical checks (slug, brand, duplicate
 *                                     slug/SKU/barcode, base price, primary image)
 *   getPublishThresholds()          → min completeness, min quality, require approval
 *   governance.types.ts             → allowed status transitions
 *
 * Nothing here invents a rule: a blocker appears only when one of those
 * sources reports it, and it maps to the wizard step where the operator can
 * fix it. This module is pure so it can be unit-tested without a database.
 */

export type LifecycleStatus =
  | 'draft'
  | 'pending_approval'
  | 'changes_requested'
  | 'approved'
  | 'scheduled'
  | 'published'
  | 'archived';

export type WizardStep =
  | 'basic'
  | 'media'
  | 'attributes'
  | 'variants'
  | 'pricing'
  | 'inventory'
  | 'content'
  | 'specifications'
  | 'compliance'
  | 'gifting'
  | 'seo'
  | 'discovery'
  | 'preview'
  | 'review'
  | 'approval';

export interface LifecycleBlocker {
  key: string;
  label: string;
  step: WizardStep;
  severity: 'critical' | 'warning';
  suggestion?: string;
}

export type LifecycleActionCode =
  | 'complete_step'
  | 'review'
  | 'submit_for_review'
  | 'approve'
  | 'publish'
  | 'publish_changes'
  | 'published'
  | 'restore'
  | 'wait_for_approver';

export interface LifecycleNextAction {
  code: LifecycleActionCode;
  label: string;
  step: WizardStep;
  /** True when the signed-in admin can perform it right now. */
  enabled: boolean;
  /** Why it is disabled, when it is. */
  reason?: string;
}

export interface LifecyclePermissions {
  write: boolean;
  approve: boolean;
  publish: boolean;
  override: boolean;
  /** The signed-in admin created this product. */
  isCreator: boolean;
}

export interface LifecycleGuidanceInput {
  status: LifecycleStatus;
  thresholds: { minCompleteness: number; minQualityScore: number; requireApproval: boolean };
  readiness: { publishReadyPercent: number; overallScore: number };
  checks: Array<{ key: string; label: string; severity: 'critical' | 'warning' | 'ok'; status: 'ok' | 'warn' | 'missing'; suggestion?: string }>;
  permissions: LifecyclePermissions;
  /** Steps the product has data for (drives the X / N progress). */
  completedSteps: WizardStep[];
  totalSteps: number;
  hasUnpublishedChanges?: boolean;
}

export interface LifecycleGuidance {
  status: LifecycleStatus;
  statusLabel: string;
  progress: { completed: number; total: number };
  /** Everything that stops publishing today, most actionable first. */
  blockers: LifecycleBlocker[];
  /** Nice-to-haves; never block publishing. */
  warnings: LifecycleBlocker[];
  /** The publish gates as the API will evaluate them. */
  gates: {
    dataComplete: boolean;
    completeness: { value: number; min: number; ok: boolean };
    quality: { value: number; min: number; ok: boolean };
    approval: { required: boolean; ok: boolean };
  };
  canSubmitForReview: boolean;
  canApprove: boolean;
  canPublish: boolean;
  /** True when the product is published and has unsaved edits. */
  hasUnpublishedChanges: boolean;
  /** Headline the panel shows above the blockers. */
  headline: string;
  nextAction: LifecycleNextAction;
  permissions: LifecyclePermissions;
}

export const STATUS_LABELS: Record<LifecycleStatus, string> = {
  draft: 'Draft',
  pending_approval: 'Ready for approval',
  changes_requested: 'Changes requested',
  approved: 'Approved',
  scheduled: 'Scheduled',
  published: 'Published',
  archived: 'Archived',
};

/** Which wizard step fixes which check. Keys are the readiness/validation check keys. */
export const CHECK_STEP: Record<string, WizardStep> = {
  name: 'basic',
  description: 'basic',
  category: 'basic',
  brand: 'basic',
  slug: 'basic',
  duplicate_slug: 'basic',
  collection: 'basic',
  return_policy: 'compliance',
  images: 'media',
  primary_image: 'media',
  gallery: 'media',
  alt_text: 'media',
  video: 'media',
  variants: 'variants',
  duplicate_sku: 'variants',
  duplicate_barcode: 'variants',
  pricing: 'pricing',
  base_price: 'pricing',
  mrp: 'pricing',
  inventory: 'inventory',
  seo: 'seo',
  meta_keywords: 'seo',
  specifications: 'specifications',
  faqs: 'content',
  learning_benefits: 'content',
  safety: 'compliance',
  safety_cert: 'compliance',
  gift_info: 'gifting',
  age: 'discovery',
};

export const STEP_LABELS: Record<WizardStep, string> = {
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

/** Wizard order, used to pick the *first* step that needs work. */
const STEP_ORDER: WizardStep[] = [
  'basic', 'media', 'attributes', 'variants', 'pricing', 'inventory', 'content',
  'specifications', 'compliance', 'gifting', 'seo', 'discovery', 'preview', 'review', 'approval',
];

export function buildLifecycleGuidance(input: LifecycleGuidanceInput): LifecycleGuidance {
  const { status, thresholds, readiness, permissions } = input;

  const toBlocker = (c: LifecycleGuidanceInput['checks'][number]): LifecycleBlocker => ({
    key: c.key,
    label: c.label,
    step: CHECK_STEP[c.key] ?? 'basic',
    severity: c.severity === 'critical' ? 'critical' : 'warning',
    suggestion: c.suggestion,
  });
  const byStep = (a: LifecycleBlocker, b: LifecycleBlocker) => STEP_ORDER.indexOf(a.step) - STEP_ORDER.indexOf(b.step);

  const blockers = input.checks.filter((c) => c.severity === 'critical' && c.status !== 'ok').map(toBlocker).sort(byStep);
  const warnings = input.checks.filter((c) => c.severity === 'warning' && c.status !== 'ok').map(toBlocker).sort(byStep);

  const completeness = { value: readiness.publishReadyPercent, min: thresholds.minCompleteness, ok: readiness.publishReadyPercent >= thresholds.minCompleteness };
  const quality = { value: readiness.overallScore, min: thresholds.minQualityScore, ok: readiness.overallScore >= thresholds.minQualityScore };
  const dataComplete = blockers.length === 0 && completeness.ok && quality.ok;
  const approvalOk = !thresholds.requireApproval || status === 'approved' || status === 'scheduled' || status === 'published';

  const canSubmitForReview = (status === 'draft' || status === 'changes_requested') && permissions.write && readiness.publishReadyPercent >= 60;
  const selfApprovalBlocked = permissions.isCreator && !permissions.override;
  const canApprove = status === 'pending_approval' && permissions.approve && !selfApprovalBlocked;
  const hasUnpublishedChanges = input.hasUnpublishedChanges ?? false;
  // plm:override is applied only when a request explicitly sends override:true;
  // the guided path never does, so the guidance reflects the un-overridden rules.
  //
  // A *published* product that has pending edits is publishable too — that is
  // the `publish_changes` action, and it is the only way an operator can push
  // a price/MRP correction live. Gating on `approved | scheduled` alone is what
  // left the Publish button permanently disabled after editing a live product.
  const canPublish =
    (status === 'approved' ||
      status === 'scheduled' ||
      (status === 'published' && hasUnpublishedChanges)) &&
    permissions.publish &&
    dataComplete;

  const progress = { completed: Math.min(input.completedSteps.length, input.totalSteps), total: input.totalSteps };

  let headline: string;
  let nextAction: LifecycleNextAction;

  if (status === 'published') {
    headline = 'This product is live on the storefront.';
    nextAction = { code: 'published', label: 'Published ✓', step: 'approval', enabled: false };
    if (hasUnpublishedChanges) {
      headline = 'You have unpublished changes. Publish them to make them live on the storefront.';
      nextAction = {
        code: 'publish_changes',
        label: 'Publish Changes',
        step: 'approval',
        enabled: canPublish,
        reason: canPublish
          ? undefined
          : !permissions.publish
            ? 'Requires the plm:publish permission.'
            : blockers.length
              // Name the step that unblocks it: a disabled button with no route
              // to the fix is what leaves an operator stuck.
              ? `Fix ${STEP_LABELS[blockers[0]!.step]} first — missing: ${blockers.map((b) => b.label).join(', ')}.`
              : !completeness.ok
                ? `Completeness ${completeness.value}% is below the required ${completeness.min}%.`
                : `Quality score ${quality.value}% is below the required ${quality.min}%.`,
      };
    }
  } else if (status === 'archived') {
    headline = 'Archived products are not visible to customers.';
    nextAction = { code: 'restore', label: 'Restore to draft', step: 'approval', enabled: permissions.write };
  } else if (!dataComplete) {
    const first = blockers[0];
    const missing = blockers.map((b) => b.label);
    headline = first
      ? `Product cannot be published yet. Missing: ${missing.join(', ')}.`
      : !completeness.ok
        ? `Product cannot be published yet: completeness ${completeness.value}% is below the required ${completeness.min}%.`
        : `Product cannot be published yet: quality score ${quality.value}% is below the required ${quality.min}%.`;
    const step = first?.step ?? 'review';
    nextAction = {
      code: 'complete_step',
      label: first ? `Complete ${STEP_LABELS[step]}` : 'Review Product',
      step,
      enabled: permissions.write,
      reason: permissions.write ? undefined : 'Requires the plm:write permission.',
    };
  } else if (status === 'draft' || status === 'changes_requested') {
    headline = status === 'changes_requested'
      ? 'A reviewer asked for changes. Fix them, then submit for review again.'
      : 'All required product data is complete. Submit the product for review.';
    nextAction = {
      code: 'submit_for_review',
      label: 'Submit for Review',
      step: 'approval',
      enabled: canSubmitForReview,
      reason: canSubmitForReview ? undefined : permissions.write ? 'Readiness is below the 60% needed to submit.' : 'Requires the plm:write permission.',
    };
  } else if (status === 'pending_approval') {
    if (!thresholds.requireApproval) {
      headline = 'Approval is not required by store settings. Publish when ready.';
    } else if (canApprove) {
      headline = permissions.isCreator
        ? 'Product is ready for publishing. Approval is required first — you have approval permission for your own products.'
        : 'Product is ready for publishing. Approval is required first — you can approve it.';
    } else {
      headline = selfApprovalBlocked && permissions.approve
        ? 'Product is waiting for approval. Your role cannot approve its own submission; another approver (or an account with plm:override) must approve it.'
        : 'Product is waiting for an approver (plm:approve).';
    }
    nextAction = canApprove
      ? { code: 'approve', label: 'Approve Product', step: 'approval', enabled: true }
      : { code: 'wait_for_approver', label: 'Waiting for approval', step: 'approval', enabled: false, reason: headline };
  } else {
    // approved / scheduled
    headline = canPublish
      ? 'Product approved and ready to publish.'
      : permissions.publish
        ? 'Product is approved but a publish gate is not met.'
        : 'Product is approved. Publishing requires the plm:publish permission.';
    nextAction = {
      code: 'publish',
      label: 'Publish Product',
      step: 'approval',
      enabled: canPublish,
      reason: canPublish ? undefined : headline,
    };
  }

  return {
    status,
    statusLabel: STATUS_LABELS[status],
    progress,
    blockers,
    warnings,
    gates: { dataComplete, completeness, quality, approval: { required: thresholds.requireApproval, ok: approvalOk } },
    canSubmitForReview,
    canApprove,
    canPublish,
    headline,
    nextAction,
    permissions,
    hasUnpublishedChanges,
  };
}
