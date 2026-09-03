'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@repo/ui/card';
import { Input } from '@repo/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@repo/ui/dialog';
import { getTwoFactorStatus, regenerateRecoveryCodes } from '@/lib/auth';
import { RecoveryCodes } from '@/components/auth/recovery-codes';

/**
 * Two-factor status and recovery-code management.
 *
 * There is deliberately no "disable two-factor" control anywhere in this UI —
 * it is mandatory for every administrator, and the API has no endpoint that
 * would turn it off. Losing an authenticator is handled by a recovery code, or
 * by a Super Admin reset that forces fresh enrolment.
 */
export function AdminTwoFactorCard() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [newCodes, setNewCodes] = useState<string[] | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-2fa-status'],
    queryFn: getTwoFactorStatus,
  });

  const regenerate = useMutation({
    mutationFn: () => regenerateRecoveryCodes(password, code.trim()),
    onSuccess: (codes) => {
      setNewCodes(codes);
      setPassword('');
      setCode('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['admin-2fa-status'] });
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : 'Unable to regenerate your codes.');
    },
  });

  const enabled = data?.twoFactorStatus === 'enabled';
  const remaining = data?.recoveryCodesRemaining ?? 0;
  const lowOnCodes = enabled && remaining > 0 && remaining <= 3;

  const closeDialog = () => {
    setDialogOpen(false);
    setNewCodes(null);
    setPassword('');
    setCode('');
    setError(null);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Two-factor authentication</CardTitle>
        <CardDescription>
          Required for every administrator. Your authenticator app is the second thing you need to
          sign in.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
              <div className="flex items-center gap-3">
                <ShieldCheck
                  className={enabled ? 'h-5 w-5 text-emerald-600' : 'h-5 w-5 text-amber-600'}
                  aria-hidden
                />
                <div className="text-sm">
                  <p className="font-medium">
                    {enabled ? 'Authenticator app active' : 'Setup not finished'}
                  </p>
                  <p className="text-muted-foreground">
                    {enabled && data?.enrolledAt
                      ? `Enrolled ${new Date(data.enrolledAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}`
                      : 'You will be asked to set this up at your next sign-in.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
              <div className="flex items-center gap-3">
                <KeyRound
                  className={lowOnCodes ? 'h-5 w-5 text-amber-600' : 'h-5 w-5 text-muted-foreground'}
                  aria-hidden
                />
                <div className="text-sm">
                  <p className="font-medium">Recovery codes</p>
                  <p className={lowOnCodes ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground'}>
                    {remaining} unused {remaining === 1 ? 'code' : 'codes'} remaining
                    {lowOnCodes ? ' — generate a new set soon' : ''}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!enabled}
                onClick={() => setDialogOpen(true)}
              >
                Generate new codes
              </Button>
            </div>
          </>
        )}
      </CardContent>

      <Dialog open={dialogOpen} onOpenChange={(open) => (open ? setDialogOpen(true) : closeDialog())}>
        <DialogContent className="sm:max-w-md">
          {newCodes ? (
            <>
              <DialogHeader>
                <DialogTitle>Your new recovery codes</DialogTitle>
                <DialogDescription>Your previous codes no longer work.</DialogDescription>
              </DialogHeader>
              <RecoveryCodes
                codes={newCodes}
                title="Save these now"
                description="This is the only time they will be shown."
                confirmLabel="Done"
                onConfirm={closeDialog}
              />
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Generate new recovery codes</DialogTitle>
                <DialogDescription>
                  Your existing codes stop working immediately. Confirm with your password and a
                  code from your authenticator.
                </DialogDescription>
              </DialogHeader>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  regenerate.mutate();
                }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <label htmlFor="regen-password" className="block text-sm font-medium">
                    Password
                  </label>
                  <Input
                    id="regen-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="regen-code" className="block text-sm font-medium">
                    Authenticator code
                  </label>
                  <Input
                    id="regen-code"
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
                  <Button type="button" variant="outline" onClick={closeDialog}>
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={regenerate.isPending || !password || code.length !== 6}
                  >
                    {regenerate.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                        Generating…
                      </>
                    ) : (
                      'Generate codes'
                    )}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
