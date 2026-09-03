'use client';

import { useState } from 'react';
import { Loader2, ShieldAlert } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@repo/ui/dialog';
import { verifyStepUp } from '@/lib/auth';

interface StepUpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called after a successful re-authentication, to retry the blocked action. */
  onVerified: () => void;
  /** What the admin was trying to do, so the prompt is not context-free. */
  action?: string;
}

/**
 * Re-authentication prompt for sensitive operations.
 *
 * Freshness is recorded on the current device session for five minutes, so a
 * burst of related admin actions needs one confirmation, not one per click —
 * and stepping up here does not unlock anything on the admin's other devices.
 */
export function StepUpDialog({ open, onOpenChange, onVerified, action }: StepUpDialogProps) {
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setPassword('');
    setCode('');
    setError(null);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await verifyStepUp(password, code.trim());
      reset();
      onOpenChange(false);
      onVerified();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
      setPassword('');
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-600" aria-hidden />
            Confirm it&apos;s you
          </DialogTitle>
          <DialogDescription>
            {action
              ? `Confirm your identity to ${action}.`
              : 'This action needs your password and authenticator code.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="stepup-password" className="block text-sm font-medium">
              Password
            </label>
            <Input
              id="stepup-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              autoFocus
              required
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="stepup-code" className="block text-sm font-medium">
              Authenticator code
            </label>
            <Input
              id="stepup-code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              className="text-center font-mono tracking-[0.4em]"
              required
            />
          </div>

          {error ? (
            <div
              role="alert"
              className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !password || code.length !== 6}>
              {busy ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                  Verifying…
                </>
              ) : (
                'Confirm'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Wires a mutation to the step-up dialog: run the action, and when the API
 * says re-authentication is needed, open the dialog and retry afterwards.
 */
export function useStepUp() {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [action, setAction] = useState<string | undefined>();

  return {
    open,
    action,
    setOpen,
    /** Call from a mutation's onError when `isStepUpRequired(error)`. */
    require(retry: () => void, description?: string) {
      setPending(() => retry);
      setAction(description);
      setOpen(true);
    },
    onVerified() {
      const retry = pending;
      setPending(null);
      retry?.();
    },
  };
}
