'use client';

import { useState } from 'react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { AI_ACTIONS_BY_STEP, type WizardStepId } from './wizard-config';

/**
 * Floating AI Assistant — one panel for all steps.
 * Actions are step-scoped but never product-type-specific.
 */
export function AiAssistantDrawer({
  step,
  onAction,
  onCancel,
  busy,
  activeJobId,
}: {
  step: WizardStepId;
  onAction: (actionId: string) => void | Promise<void>;
  onCancel?: () => void;
  busy?: boolean;
  activeJobId?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const actions = AI_ACTIONS_BY_STEP[step] ?? [];

  return (
    <div className="fixed bottom-6 right-6 z-40 flex flex-col items-end gap-2">
      {open ? (
        <Card className="w-72 shadow-lg">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">✨ AI</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {busy ? (
              <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 px-2 py-1.5 text-xs text-amber-900">
                <p>Generating… (job running in background)</p>
                {activeJobId ? <p className="font-mono text-[10px] opacity-70">Job {activeJobId.slice(0, 8)}…</p> : null}
                {onCancel ? (
                  <Button type="button" variant="outline" size="sm" className="h-7 w-full" onClick={() => onCancel()}>
                    Cancel
                  </Button>
                ) : null}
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
