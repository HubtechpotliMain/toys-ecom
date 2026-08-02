'use client';

import Link from 'next/link';
import { Badge } from '@repo/ui/badge';
import { Button } from '@repo/ui/button';
import { WIZARD_STEP_LABELS, type WizardStepId } from './wizard-config';
import type { WizardUiMode } from './wizard-prefs';

function formatRelative(ms: number | null): string | null {
  if (ms == null) return null;
  const sec = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (sec < 5) return 'just now';
  if (sec < 60) return `${sec} sec ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} min ago`;
  return `${Math.floor(min / 60)} hr ago`;
}

export function WizardHeader({
  mode,
  productName,
  categoryName,
  status,
  stepIndex,
  totalCount,
  currentStep,
  nextStep,
  uiMode,
  onUiModeChange,
  lastSavedAt,
  autoSaved,
}: {
  mode: 'create' | 'edit';
  productName?: string;
  categoryName?: string;
  status?: string;
  /** 1-based current step index */
  stepIndex: number;
  totalCount: number;
  currentStep: WizardStepId;
  nextStep?: WizardStepId | null;
  uiMode: WizardUiMode;
  onUiModeChange: (m: WizardUiMode) => void;
  lastSavedAt?: number | null;
  autoSaved?: boolean;
}) {
  return (
    <div className="mb-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <nav className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground" aria-label="Breadcrumb">
          <Link href="/products" className="hover:text-foreground">
            Products
          </Link>
          <span aria-hidden>›</span>
          <span className="font-medium text-foreground">
            {mode === 'create' ? 'Create Product' : productName?.trim() || 'Edit Product'}
          </span>
        </nav>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {status ? <Badge variant="secondary">{status}</Badge> : null}
          {autoSaved ? <span>Autosaved</span> : null}
          {lastSavedAt ? <span>· {formatRelative(lastSavedAt)}</span> : null}
          <div className="ml-1 flex items-center gap-0.5 rounded-md border border-border p-0.5">
            <Button
              type="button"
              size="sm"
              variant={uiMode === 'guided' ? 'default' : 'ghost'}
              className="h-7 px-2 text-xs"
              onClick={() => onUiModeChange('guided')}
            >
              Guided
            </Button>
            <Button
              type="button"
              size="sm"
              variant={uiMode === 'quick' ? 'default' : 'ghost'}
              className="h-7 px-2 text-xs"
              onClick={() => onUiModeChange('quick')}
            >
              Quick
            </Button>
          </div>
        </div>
      </div>

      {(productName?.trim() || categoryName) && (
        <div className="min-w-0 border-b border-border pb-4">
          <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">
            {categoryName ? <span className="text-muted-foreground">{categoryName} · </span> : null}
            {productName?.trim() || (mode === 'create' ? 'Create Product' : 'Edit Product')}
          </h1>
        </div>
      )}

      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
        <span className="font-medium text-foreground">
          Step {stepIndex} of {totalCount}
        </span>
        <span className="text-muted-foreground">{WIZARD_STEP_LABELS[currentStep]}</span>
        {nextStep ? (
          <span className="text-muted-foreground">
            · Next: <span className="font-medium text-foreground">{WIZARD_STEP_LABELS[nextStep]}</span>
          </span>
        ) : (
          <span className="font-medium text-emerald-600">· Ready to review</span>
        )}
      </div>
    </div>
  );
}
