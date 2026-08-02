'use client';

import Link from 'next/link';
import { Badge } from '@repo/ui/badge';
import { Button } from '@repo/ui/button';
import { WIZARD_STEP_ETA_MIN, WIZARD_STEP_LABELS, type WizardStepId } from './wizard-config';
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
  completedCount,
  totalCount,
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
  completedCount: number;
  totalCount: number;
  nextStep?: WizardStepId | null;
  uiMode: WizardUiMode;
  onUiModeChange: (m: WizardUiMode) => void;
  lastSavedAt?: number | null;
  autoSaved?: boolean;
}) {
  const crumbTail = productName?.trim() || (mode === 'create' ? 'Create' : 'Edit');
  const nextEta = nextStep ? WIZARD_STEP_ETA_MIN[nextStep] : null;

  return (
    <div className="mb-4 space-y-3">
      <nav className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground" aria-label="Breadcrumb">
        <Link href="/products" className="hover:text-foreground">
          Products
        </Link>
        <span aria-hidden>›</span>
        <span>{mode === 'create' ? 'Create' : 'Edit'}</span>
        {productName?.trim() ? (
          <>
            <span aria-hidden>›</span>
            <span className="font-medium text-foreground">{productName}</span>
          </>
        ) : null}
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          {productName?.trim() ? (
            <>
              <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">
                {categoryName ? <span className="text-muted-foreground">{categoryName} · </span> : null}
                {productName}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {status ? <Badge variant="secondary">{status}</Badge> : null}
                {autoSaved ? <span>Auto Saved</span> : null}
                {lastSavedAt ? <span>· {formatRelative(lastSavedAt)}</span> : null}
              </div>
            </>
          ) : (
            <>
              <h1 className="text-xl font-semibold tracking-tight">
                {mode === 'create' ? 'Create Product' : 'Edit Product'}
              </h1>
              <p className="text-sm text-muted-foreground">Guided catalog workflow — one decision per step.</p>
            </>
          )}
        </div>
        <div className="flex items-center gap-1 rounded-md border border-border p-0.5">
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

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {completedCount} of {totalCount} sections completed
          </span>
          {nextStep ? (
            <span>
              Next: <span className="font-medium text-foreground">{WIZARD_STEP_LABELS[nextStep]}</span>
              {nextEta != null ? ` · ~${nextEta} min` : null}
            </span>
          ) : (
            <span className="font-medium text-emerald-600">All sections visited</span>
          )}
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-300"
            style={{ width: `${totalCount ? Math.round((completedCount / totalCount) * 100) : 0}%` }}
          />
        </div>
      </div>
    </div>
  );
}
