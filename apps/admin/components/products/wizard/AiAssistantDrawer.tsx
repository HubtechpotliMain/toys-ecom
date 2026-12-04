'use client';

import { useEffect, useState } from 'react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { AI_ACTIONS_BY_STEP, type WizardStepId } from './wizard-config';
import { AiProviderHint } from '@/components/ai/ai-provider-hint';
import type { AiJobStage } from './WizardSaveManager';

/**
 * Floating AI Assistant — one panel for all steps.
 * Actions are step-scoped but never product-type-specific.
 */
export function AiAssistantDrawer({
  step,
  onAction,
  onCancel,
  onRetry,
  busy,
  activeJobId,
  stageLabel,
  stage,
  jobError,
  autoOpen,
  onAutoOpenHandled,
  notes,
  onNotesChange,
}: {
  step: WizardStepId;
  onAction: (actionId: string) => void | Promise<void>;
  onCancel?: () => void | Promise<void>;
  onRetry?: () => void | Promise<void>;
  busy?: boolean;
  activeJobId?: string | null;
  stageLabel?: string;
  stage?: AiJobStage;
  jobError?: string | null;
  autoOpen?: boolean;
  onAutoOpenHandled?: () => void;
  /** Facts staff type for Claude. Shown when the step offers "Write content with Claude". */
  notes?: string;
  onNotesChange?: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const actions = AI_ACTIONS_BY_STEP[step] ?? [];
  const showFailure = Boolean(jobError) || stage === 'failed' || stage === 'stuck';
  const showProgress = Boolean(busy) && !showFailure;

  useEffect(() => {
    if (autoOpen) {
      setOpen(true);
      onAutoOpenHandled?.();
    }
  }, [autoOpen, onAutoOpenHandled]);

  useEffect(() => {
    if (!busy) {
      setElapsedSec(0);
      return;
    }
    const t0 = Date.now();
    const id = setInterval(() => setElapsedSec(Math.floor((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(id);
  }, [busy]);

  return (
    <div className="fixed bottom-6 right-6 z-40 flex flex-col items-end gap-2">
      {open ? (
        <Card className="max-h-[80vh] w-80 overflow-y-auto shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm">✨ AI</CardTitle>
            <AiProviderHint task="content_pack" />
          </CardHeader>
          <CardContent className="space-y-2">
            {showProgress ? (
              <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 px-2 py-1.5 text-xs text-amber-900">
                <p>
                  {stageLabel || 'Generating…'}
                  {elapsedSec > 0 ? ` · ${elapsedSec}s` : ''}
                </p>
                {activeJobId ? (
                  <p className="font-mono text-[10px] opacity-70">Job {activeJobId.slice(0, 8)}…</p>
                ) : null}
                {onCancel ? (
                  <Button type="button" variant="outline" size="sm" className="h-7 w-full" onClick={() => void onCancel()}>
                    Cancel
                  </Button>
                ) : null}
              </div>
            ) : null}
            {showFailure ? (
              <div className="space-y-2 rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-900">
                <p>{stage === 'stuck' ? 'Job stuck — Retry' : jobError || 'AI generation failed. Retry'}</p>
                {onRetry ? (
                  <Button type="button" variant="outline" size="sm" className="h-7 w-full" onClick={() => void onRetry()}>
                    Retry
                  </Button>
                ) : null}
              </div>
            ) : null}
            {onNotesChange && actions.some((a) => a.id === 'claude_content') ? (
              <div className="space-y-1">
                <label htmlFor="claude-staff-notes" className="text-xs font-medium">
                  Facts from the box or supplier
                </label>
                <textarea
                  id="claude-staff-notes"
                  value={notes ?? ''}
                  onChange={(e) => onNotesChange(e.target.value.slice(0, 2000))}
                  rows={5}
                  disabled={busy}
                  placeholder={'One fact per line, for example:\nMaterial: die-cast metal and ABS plastic\nSize: 15 x 6 x 4 cm\nBattery: 3 x LR44, included\nIn the box: 1 car, 1 display base'}
                  className="w-full rounded-md border px-2 py-1.5 text-xs"
                />
                <p className="text-[11px] leading-snug text-muted-foreground">
                  The AI treats these as true and uses them for the description, specifications and safety notes. Type only what the box or supplier says.
                </p>
              </div>
            ) : null}
            {actions.length === 0 ? (
              <p className="text-xs text-muted-foreground">No AI actions for this step. Continue filling fields.</p>
            ) : (
              actions.map((a) => (
                <Button
                  key={a.id}
                  variant="outline"
                  size="sm"
                  className="w-full justify-start"
                  disabled={busy}
                  onClick={() => void onAction(a.id)}
                >
                  {a.label}
                </Button>
              ))
            )}
            <Button variant="ghost" size="sm" className="w-full" onClick={() => setOpen(false)}>
              Close
            </Button>
          </CardContent>
        </Card>
      ) : null}
      <Button
        type="button"
        size="sm"
        className="h-9 rounded-full px-3 text-xs shadow-md"
        onClick={() => setOpen((v) => !v)}
        aria-label="AI"
      >
        {busy ? '…' : '✨ AI'}
      </Button>
    </div>
  );
}
