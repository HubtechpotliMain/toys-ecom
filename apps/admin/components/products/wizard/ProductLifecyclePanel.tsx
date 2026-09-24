'use client';

import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import type { ProductLifecycleGuidance, ProductLifecycleWizardStep } from '@repo/types';
import { Badge } from '@repo/ui/badge';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { WIZARD_STEP_LABELS, type WizardStepId } from './wizard-config';

/**
 * "What do I click next?"
 *
 * Everything shown here comes from GET /admin/plm/products/:id/lifecycle,
 * which is computed by the same quality/validation/threshold/RBAC services
 * the submit, approve and publish endpoints enforce. The panel never decides
 * anything itself: it renders the status, the progress, every unmet gate with
 * a button that jumps to the wizard step that fixes it, and the single next
 * action with the reason when the signed-in admin cannot perform it.
 *
 * Lifecycle (existing statuses, enforced by the API):
 *   draft → pending_approval → approved → published
 *              ↘ changes_requested ↗
 */

export type ProductLifecycleStatus = ProductLifecycleGuidance['status'];

const STATUS_TONE: Record<ProductLifecycleStatus, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  draft: 'outline',
  pending_approval: 'secondary',
  changes_requested: 'destructive',
  approved: 'default',
  scheduled: 'default',
  published: 'default',
  archived: 'outline',
};

export interface ProductLifecyclePanelProps {
  productId?: string;
  guidance: ProductLifecycleGuidance | null | undefined;
  loading?: boolean;
  error?: string | null;
  onNavigate: (step: WizardStepId) => void;
  onSubmit: () => void;
  onApprove: () => void;
  onPublish: () => void;
  onRestore?: () => void;
  submitPending?: boolean;
  approvePending?: boolean;
  publishPending?: boolean;
  /** Compact variant for the Review step (no card chrome duplication). */
  compact?: boolean;
}

function stepLabel(step: ProductLifecycleWizardStep) {
  return WIZARD_STEP_LABELS[step as WizardStepId] ?? step;
}

export function ProductLifecyclePanel({
  productId,
  guidance,
  loading,
  error,
  onNavigate,
  onSubmit,
  onApprove,
  onPublish,
  onRestore,
  submitPending,
  approvePending,
  publishPending,
  compact,
}: ProductLifecyclePanelProps) {
  if (!productId) {
    return (
      <Card data-testid="product-lifecycle-panel">
        <CardHeader>
          <CardTitle className="text-lg">Publish</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">Create the product draft first.</CardContent>
      </Card>
    );
  }

  const g = guidance;
  const pending = Boolean(submitPending || approvePending || publishPending);

  const actionButton = (() => {
    if (!g) return null;
    const a = g.nextAction;
    const busy =
      (a.code === 'submit_for_review' && submitPending) ||
      (a.code === 'approve' && approvePending) ||
      (a.code === 'publish' && publishPending);
    const spinner = busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null;
    switch (a.code) {
      case 'complete_step':
      case 'review':
        return (
          <Button data-testid="lifecycle-next-action" disabled={!a.enabled} onClick={() => onNavigate(a.step as WizardStepId)}>
            {a.label} →
          </Button>
        );
      case 'submit_for_review':
        return (
          <Button data-testid="lifecycle-next-action" disabled={!a.enabled || pending} onClick={onSubmit}>
            {spinner}
            {a.label}
          </Button>
        );
      case 'approve':
        return (
          <Button data-testid="lifecycle-next-action" disabled={!a.enabled || pending} onClick={onApprove}>
            {spinner}
            {a.label} →
          </Button>
        );
      case 'publish':
        return (
          <Button data-testid="lifecycle-next-action" disabled={!a.enabled || pending} onClick={onPublish}>
            {spinner}
            {a.label} →
          </Button>
        );
      case 'publish_changes':
        return (
          <Button data-testid="lifecycle-next-action" disabled={!a.enabled || pending} onClick={onPublish} variant="default">
            {spinner}
            {a.label} →
          </Button>
        );
      case 'published':
        return (
          <Button data-testid="lifecycle-next-action" variant="secondary" disabled>
            Published ✓
          </Button>
        );
      case 'restore':
        return (
          <Button data-testid="lifecycle-next-action" variant="outline" disabled={!a.enabled || !onRestore} onClick={onRestore}>
            {a.label}
          </Button>
        );
      case 'wait_for_approver':
      default:
        return (
          <Button data-testid="lifecycle-next-action" variant="outline" disabled>
            {a.label}
          </Button>
        );
    }
  })();

  return (
    <Card data-testid="product-lifecycle-panel">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-lg">{compact ? 'Publishing' : 'Publish'}</CardTitle>
          {g ? (
            <Badge variant={STATUS_TONE[g.status]} data-testid="product-lifecycle-status">
              {g.statusLabel}
            </Badge>
          ) : null}
        </div>
        <p className="text-sm text-muted-foreground">Draft → Ready for review → Approved → Published</p>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading && !g ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Checking publish readiness…
          </p>
        ) : null}
        {error ? (
          <p className="text-sm text-red-700" data-testid="lifecycle-error">
            Could not load publish readiness — {error}
          </p>
        ) : null}

        {g ? (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label="Current status" value={g.statusLabel} />
              <Stat label="Progress" value={`${g.progress.completed} / ${g.progress.total} steps`} />
              <Stat
                label="Publish gates"
                value={`${[g.gates.dataComplete, g.gates.completeness.ok, g.gates.quality.ok, g.gates.approval.ok].filter(Boolean).length} / 4 met`}
              />
            </div>

            <p className="text-sm" data-testid="lifecycle-headline">
              {g.headline}
            </p>

            {g.hasUnpublishedChanges && g.status === 'published' ? (
              <p className="text-sm font-medium text-amber-600 dark:text-amber-400" data-testid="unpublished-changes-badge">
                Unpublished changes — edits are saved but not live on the storefront.
              </p>
            ) : null}

            {g.blockers.length ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-sm dark:border-amber-900 dark:bg-amber-950/30">
                <p className="mb-1 font-medium">Missing before publish</p>
                <ul className="space-y-1" data-testid="lifecycle-blockers">
                  {g.blockers.map((b) => (
                    <li key={b.key} className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        • {b.label}
                        {b.suggestion ? <span className="text-muted-foreground"> — {b.suggestion}</span> : null}
                      </span>
                      <button
                        type="button"
                        className="text-xs font-medium text-primary underline-offset-2 hover:underline"
                        onClick={() => onNavigate(b.step as WizardStepId)}
                      >
                        Go to {stepLabel(b.step)} →
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {!g.gates.completeness.ok || !g.gates.quality.ok ? (
              <ul className="space-y-1 text-xs text-muted-foreground">
                {!g.gates.completeness.ok ? (
                  <li>
                    Completeness {g.gates.completeness.value}% — store requires {g.gates.completeness.min}%.
                  </li>
                ) : null}
                {!g.gates.quality.ok ? (
                  <li>
                    Quality score {g.gates.quality.value}% — store requires {g.gates.quality.min}%. Warnings below raise it.
                  </li>
                ) : null}
              </ul>
            ) : null}

            {g.warnings.length && !compact ? (
              <details className="text-xs text-muted-foreground">
                <summary className="cursor-pointer">
                  {g.warnings.length} optional improvement{g.warnings.length === 1 ? '' : 's'} (do not block publishing)
                </summary>
                <ul className="mt-1 space-y-0.5">
                  {g.warnings.map((w) => (
                    <li key={w.key}>
                      <button type="button" className="underline-offset-2 hover:underline" onClick={() => onNavigate(w.step as WizardStepId)}>
                        {w.label} → {stepLabel(w.step)}
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}

            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Next required action</p>
              <div className="flex flex-wrap items-center gap-2">
                {actionButton}
                {g.status === 'pending_approval' && g.canApprove && g.permissions.isCreator ? (
                  <span className="text-xs text-muted-foreground">You have approval permission for your own products.</span>
                ) : null}
                {productId ? (
                  <Button variant="ghost" asChild>
                    <Link href={`/products/${productId}/preview`}>Open preview page</Link>
                  </Button>
                ) : null}
              </div>
              {!g.nextAction.enabled && g.nextAction.reason && g.nextAction.code !== 'published' ? (
                <p className="text-xs text-muted-foreground" data-testid="lifecycle-reason">
                  {g.nextAction.reason}
                </p>
              ) : null}
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border px-3 py-2">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-sm font-semibold">{value}</p>
    </div>
  );
}
