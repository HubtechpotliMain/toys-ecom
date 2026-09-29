import { describe, expect, it } from 'vitest';
import { buildLifecycleGuidance, type LifecycleGuidanceInput } from '../src/modules/plm/governance/lifecycle-guidance';

/**
 * "What do I click next?" — the mapping from the existing publish rules
 * (mandatory checklist, critical validation, thresholds, approval, RBAC) to
 * one next action. Product managers hold plm:approve + plm:override in
 * production, so self-approval is intentional and must be offered to them.
 */

const thresholds = { minCompleteness: 90, minQualityScore: 85, requireApproval: true };
const productManager = { write: true, approve: true, publish: true, override: true, isCreator: true };
const editorOnly = { write: true, approve: false, publish: false, override: false, isCreator: true };
const approverNoOverride = { write: true, approve: true, publish: true, override: false, isCreator: true };

const ok = (key: string, label: string) => ({ key, label, severity: 'ok' as const, status: 'ok' as const });
const critical = (key: string, label: string) => ({ key, label, severity: 'critical' as const, status: 'missing' as const });
const warn = (key: string, label: string) => ({ key, label, severity: 'warning' as const, status: 'warn' as const });

const base = (over: Partial<LifecycleGuidanceInput>): LifecycleGuidanceInput => ({
  status: 'draft',
  thresholds,
  readiness: { publishReadyPercent: 100, overallScore: 90 },
  checks: [ok('name', 'Product name'), ok('images', 'Product images'), ok('pricing', 'Pricing'), ok('inventory', 'Inventory')],
  permissions: productManager,
  completedSteps: ['basic', 'media', 'pricing', 'inventory'],
  totalSteps: 15,
  ...over,
});

describe('buildLifecycleGuidance', () => {
  it('lists every missing item and points at the first wizard step that fixes it (never only "approval")', () => {
    const g = buildLifecycleGuidance(
      base({
        readiness: { publishReadyPercent: 43, overallScore: 40 },
        checks: [
          critical('inventory', 'Inventory'),
          critical('primary_image', 'Primary image'),
          critical('base_price', 'Selling price'),
          critical('safety', 'Country of origin'),
          warn('faqs', 'FAQs'),
        ],
      }),
    );
    expect(g.blockers.map((b) => b.label)).toEqual(['Primary image', 'Selling price', 'Inventory', 'Country of origin']);
    expect(g.blockers.map((b) => b.step)).toEqual(['media', 'pricing', 'inventory', 'compliance']);
    expect(g.headline).toMatch(/Missing: Primary image, Selling price, Inventory, Country of origin/);
    expect(g.nextAction).toMatchObject({ code: 'complete_step', label: 'Complete Photos & Videos', step: 'media', enabled: true });
    expect(g.canSubmitForReview).toBe(false);
    expect(g.canPublish).toBe(false);
    expect(g.warnings.map((w) => w.label)).toEqual(['FAQs']);
    expect(g.progress).toEqual({ completed: 4, total: 15 });
  });

  it('a complete draft → Submit for Review', () => {
    const g = buildLifecycleGuidance(base({}));
    expect(g.gates.dataComplete).toBe(true);
    expect(g.nextAction).toMatchObject({ code: 'submit_for_review', label: 'Submit for Review', enabled: true });
    expect(g.canPublish).toBe(false);
  });

  it('threshold gates block even with no critical failures, and say which threshold', () => {
    const g = buildLifecycleGuidance(base({ readiness: { publishReadyPercent: 100, overallScore: 70 } }));
    expect(g.gates.quality.ok).toBe(false);
    expect(g.headline).toMatch(/quality score 70% is below the required 85%/);
    expect(g.nextAction).toMatchObject({ code: 'complete_step', label: 'Review Product', step: 'review' });
  });

  it('pending approval: a product manager may approve their own product (plm:override)', () => {
    const g = buildLifecycleGuidance(base({ status: 'pending_approval' }));
    expect(g.canApprove).toBe(true);
    expect(g.nextAction).toMatchObject({ code: 'approve', label: 'Approve Product', enabled: true });
    expect(g.headline).toMatch(/Approval is required first/);
    expect(g.headline).toMatch(/your own products/);
  });

  it('pending approval: an approver without override cannot approve their own submission and is told why', () => {
    const g = buildLifecycleGuidance(base({ status: 'pending_approval', permissions: approverNoOverride }));
    expect(g.canApprove).toBe(false);
    expect(g.nextAction).toMatchObject({ code: 'wait_for_approver', enabled: false });
    expect(g.headline).toMatch(/cannot approve its own submission/);
  });

  it('pending approval: an editor without plm:approve waits', () => {
    const g = buildLifecycleGuidance(base({ status: 'pending_approval', permissions: editorOnly }));
    expect(g.canApprove).toBe(false);
    expect(g.headline).toMatch(/waiting for an approver/);
  });

  it('approved → Publish Product; published → Published ✓ (no misleading button)', () => {
    const a = buildLifecycleGuidance(base({ status: 'approved' }));
    expect(a.canPublish).toBe(true);
    expect(a.nextAction).toMatchObject({ code: 'publish', label: 'Publish Product', enabled: true });
    expect(a.headline).toBe('Product approved and ready to publish.');

    const p = buildLifecycleGuidance(base({ status: 'published' }));
    expect(p.nextAction).toMatchObject({ code: 'published', label: 'Published ✓', enabled: false });
    expect(p.canPublish).toBe(false);
  });

  it('approved but a gate regressed (e.g. stock removed) → publish disabled with the reason', () => {
    const g = buildLifecycleGuidance(base({ status: 'approved', permissions: approverNoOverride, checks: [critical('inventory', 'Inventory')] }));
    expect(g.canPublish).toBe(false);
    expect(g.nextAction).toMatchObject({ code: 'complete_step', step: 'inventory' });
  });

  it('approved without plm:publish → button disabled, reason names the permission', () => {
    const g = buildLifecycleGuidance(base({ status: 'approved', permissions: editorOnly }));
    expect(g.canPublish).toBe(false);
    expect(g.nextAction).toMatchObject({ code: 'publish', enabled: false });
    expect(g.nextAction.reason).toMatch(/plm:publish/);
  });

  it('changes requested → fix then resubmit; archived → restore', () => {
    expect(buildLifecycleGuidance(base({ status: 'changes_requested' })).nextAction.code).toBe('submit_for_review');
    expect(buildLifecycleGuidance(base({ status: 'archived' })).nextAction.code).toBe('restore');
  });

  /**
   * Editing a live product (a price or MRP correction) used to leave the admin
   * with a permanently disabled "Published ✓" button and no way to push the
   * change out. Two defects caused it: `hasUnpublishedChanges` was hardcoded
   * `false` in the returned guidance, and `canPublish` only ever considered the
   * `approved | scheduled` statuses.
   */
  describe('a published product with unpublished changes', () => {
    it('reports the pending changes back to the admin instead of swallowing them', () => {
      const g = buildLifecycleGuidance(base({ status: 'published', hasUnpublishedChanges: true }));
      expect(g.hasUnpublishedChanges).toBe(true);
    });

    it('offers a working Publish Changes action', () => {
      const g = buildLifecycleGuidance(base({ status: 'published', hasUnpublishedChanges: true }));
      expect(g.canPublish).toBe(true);
      expect(g.nextAction).toMatchObject({ code: 'publish_changes', label: 'Publish Changes', enabled: true });
      expect(g.headline).toMatch(/unpublished changes/i);
    });

    it('still reports nothing pending when there are no changes', () => {
      const g = buildLifecycleGuidance(base({ status: 'published' }));
      expect(g.hasUnpublishedChanges).toBe(false);
      expect(g.canPublish).toBe(false);
      expect(g.nextAction.code).toBe('published');
    });

    it('blocks republishing when a data gate regressed, and says which step to fix', () => {
      const g = buildLifecycleGuidance(
        base({ status: 'published', hasUnpublishedChanges: true, checks: [critical('base_price', 'Selling price')] }),
      );
      expect(g.canPublish).toBe(false);
      expect(g.nextAction).toMatchObject({ code: 'publish_changes', enabled: false });
      // A disabled button must still say which step unblocks it.
      expect(g.nextAction.reason).toMatch(/Fix Pricing first/);
      expect(g.blockers.map((b) => b.step)).toEqual(['pricing']);
    });

    it('blocks republishing without plm:publish and names the permission', () => {
      const g = buildLifecycleGuidance(
        base({ status: 'published', hasUnpublishedChanges: true, permissions: editorOnly }),
      );
      expect(g.canPublish).toBe(false);
      expect(g.nextAction).toMatchObject({ code: 'publish_changes', enabled: false });
      expect(g.nextAction.reason).toMatch(/plm:publish/);
    });
  });

  it('submitting requires the existing 60% readiness floor', () => {
    const g = buildLifecycleGuidance(
      base({ readiness: { publishReadyPercent: 57, overallScore: 90 }, thresholds: { ...thresholds, minCompleteness: 50 } }),
    );
    expect(g.gates.dataComplete).toBe(true);
    expect(g.canSubmitForReview).toBe(false);
    expect(g.nextAction.reason).toMatch(/60%/);
  });
});
