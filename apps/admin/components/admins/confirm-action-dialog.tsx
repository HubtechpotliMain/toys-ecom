'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Textarea } from '@repo/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@repo/ui/dialog';

export interface ConfirmConfig {
  title: string;
  description: string;
  /** When set, the admin must type this exact value — usually the target email. */
  confirmWord: string | null;
  confirmLabel: string;
  destructive: boolean;
  requiresReason: boolean;
  onConfirm: (reason?: string) => void;
}

/**
 * Typed confirmation for irreversible administrator actions.
 *
 * The typed word is not a security control — the API enforces permissions and
 * step-up — it is a control against the realistic failure, which is clicking
 * the wrong row. The reason is: it lands in the audit record, so "why was this
 * account disabled" has an answer six months later.
 */
export function ConfirmActionDialog({
  config,
  onClose,
}: {
  config: ConfirmConfig | null;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    setTyped('');
    setReason('');
  }, [config]);

  if (!config) return null;

  const wordOk = !config.confirmWord || typed.trim() === config.confirmWord;
  const reasonOk = !config.requiresReason || reason.trim().length >= 3;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {config.destructive ? (
              <AlertTriangle className="h-5 w-5 text-destructive" aria-hidden />
            ) : null}
            {config.title}
          </DialogTitle>
          <DialogDescription>{config.description}</DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            config.onConfirm(reason.trim() || undefined);
            onClose();
          }}
          className="space-y-4"
        >
          {config.requiresReason ? (
            <div className="space-y-1.5">
              <label htmlFor="confirm-reason" className="block text-sm font-medium">
                Reason
              </label>
              <Textarea
                id="confirm-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Recorded in the audit log — e.g. “Lost phone, verified over a call”."
                rows={2}
                required
              />
            </div>
          ) : null}

          {config.confirmWord ? (
            <div className="space-y-1.5">
              <label htmlFor="confirm-word" className="block text-sm font-medium">
                Type <span className="font-mono">{config.confirmWord}</span> to confirm
              </label>
              <Input
                id="confirm-word"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                autoFocus
              />
            </div>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={config.destructive ? 'destructive' : 'default'}
              disabled={!wordOk || !reasonOk}
            >
              {config.confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
