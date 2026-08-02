'use client';

import { Check } from 'lucide-react';
import { cn } from '@repo/ui/utils';
import {
  WIZARD_NAV_GROUP,
  WIZARD_STEP_HINTS,
  WIZARD_STEP_LABELS,
  type WizardStepId,
} from './wizard-config';

export type StepStatus = 'todo' | 'current' | 'done' | 'locked';

export function WizardLeftNav({
  steps,
  current,
  statusOf,
  onSelect,
  justCompleted,
}: {
  steps: WizardStepId[];
  current: WizardStepId;
  statusOf: (id: WizardStepId) => StepStatus;
  onSelect: (id: WizardStepId) => void;
  quickMode?: boolean;
  justCompleted?: WizardStepId | null;
}) {
  return (
    <nav
      className="sticky top-6 hidden max-h-[calc(100vh-5rem)] w-[200px] shrink-0 flex-col gap-0.5 self-start overflow-y-auto rounded-lg border border-border bg-card p-2 lg:flex"
      aria-label="Product wizard steps"
    >
      <p className="mb-2 px-2 pt-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {WIZARD_NAV_GROUP}
      </p>
      {steps.map((id) => {
        const st = statusOf(id);
        const isCurrent = id === current;
        const showCheck = st === 'done' || justCompleted === id;
        return (
          <button
            key={id}
            type="button"
            disabled={st === 'locked'}
            onClick={() => onSelect(id)}
            className={cn(
              'flex min-h-[44px] w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm transition-colors',
              isCurrent && 'bg-primary/10 text-foreground',
              !isCurrent && st !== 'locked' && 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
              st === 'locked' && 'cursor-not-allowed opacity-45',
            )}
          >
            <span
              className={cn(
                'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px]',
                showCheck && 'border-emerald-500 bg-emerald-500 text-white',
                justCompleted === id && 'motion-safe:animate-pulse',
                isCurrent && !showCheck && 'border-primary bg-primary text-primary-foreground',
                !isCurrent && !showCheck && 'border-border',
              )}
            >
              {showCheck ? <Check className="h-3 w-3" /> : null}
            </span>
            <span className="min-w-0">
              <span className="block font-medium leading-tight">{WIZARD_STEP_LABELS[id]}</span>
              {isCurrent ? (
                <span className="mt-0.5 block text-[10px] leading-snug text-muted-foreground">
                  {WIZARD_STEP_HINTS[id]}
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
