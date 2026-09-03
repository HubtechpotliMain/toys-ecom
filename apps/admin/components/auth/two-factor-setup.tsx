'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, Loader2, ShieldCheck } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import {
  completeTwoFactorSetup,
  startTwoFactorSetup,
  type AuthenticatedAdmin,
  type TwoFactorSetup,
} from '@/lib/auth';
import { ApiError } from '@/lib/api-client';
import { RecoveryCodes } from './recovery-codes';

interface TwoFactorSetupProps {
  mfaToken: string;
  /** Called once the authenticator is verified and the session is live. */
  onComplete: (admin: AuthenticatedAdmin) => void;
  onExpired: () => void;
}

/**
 * Mandatory authenticator enrolment, shown between the password step and the
 * dashboard. There is no skip control, because the API will not issue a session
 * until a code from this authenticator has been verified.
 */
export function TwoFactorSetupFlow({ mfaToken, onComplete, onExpired }: TwoFactorSetupProps) {
  const [setup, setSetup] = useState<TwoFactorSetup & { qrDataUri?: string | null }>();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [secretCopied, setSecretCopied] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [pendingAdmin, setPendingAdmin] = useState<AuthenticatedAdmin | null>(null);

  useEffect(() => {
    let cancelled = false;
    startTwoFactorSetup(mfaToken)
      .then((data) => {
        if (!cancelled) setSetup(data);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) onExpired();
        else setError(err instanceof Error ? err.message : 'Unable to start setup.');
      });
    return () => {
      cancelled = true;
    };
  }, [mfaToken, onExpired]);

  const copySecret = async () => {
    if (!setup?.secret) return;
    try {
      await navigator.clipboard.writeText(setup.secret);
      setSecretCopied(true);
      setTimeout(() => setSecretCopied(false), 2000);
    } catch {
      // Clipboard access can be denied; the secret is selectable on screen.
    }
  };

  const verify = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await completeTwoFactorSetup(mfaToken, code.trim());
      // Recovery codes appear exactly once. Hold the session until the user has
      // confirmed they saved them, rather than navigating straight past.
      setPendingAdmin(result.admin);
      setRecoveryCodes(result.recoveryCodes);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'That code is not valid. Please try again.',
      );
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  if (recoveryCodes && pendingAdmin) {
    return (
      <RecoveryCodes
        codes={recoveryCodes}
        title="Save your recovery codes"
        description="These are the only way back in if you lose your phone. They will not be shown again."
        confirmLabel="I have saved my codes — continue"
        onConfirm={() => onComplete(pendingAdmin)}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-md border border-primary/20 bg-primary/5 p-3">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
        <div className="text-sm">
          <p className="font-medium">Set up two-factor authentication</p>
          <p className="text-muted-foreground">
            Every administrator account needs an authenticator app. This is a one-time setup.
          </p>
        </div>
      </div>

      {!setup && !error ? (
        <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
          Preparing your setup…
        </div>
      ) : null}

      {setup ? (
        <>
          <ol className="space-y-4 text-sm">
            <li>
              <p className="font-medium">1. Scan this code</p>
              <p className="mb-3 text-muted-foreground">
                Use Google Authenticator, 1Password, Authy, or any TOTP app.
              </p>
              {setup.qrDataUri ? (
                <div className="flex justify-center rounded-lg border bg-white p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={setup.qrDataUri}
                    alt="QR code for two-factor authentication setup"
                    width={200}
                    height={200}
                    className="h-[200px] w-[200px]"
                  />
                </div>
              ) : (
                <p className="text-muted-foreground">
                  QR code unavailable — enter the key below manually.
                </p>
              )}
            </li>

            <li>
              <p className="font-medium">Or enter this key manually</p>
              <div className="mt-2 flex items-center gap-2">
                <code className="flex-1 select-all break-all rounded border bg-muted px-3 py-2 font-mono text-xs">
                  {setup.secret}
                </code>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={copySecret}
                  aria-label="Copy setup key"
                >
                  {secretCopied ? (
                    <Check className="h-4 w-4" aria-hidden />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden />
                  )}
                </Button>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Account: {setup.account}</p>
            </li>
          </ol>

          <form onSubmit={verify} className="space-y-3">
            <label htmlFor="setup-code" className="block text-sm font-medium">
              2. Enter the 6-digit code from your app
            </label>
            <Input
              id="setup-code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              className="text-center font-mono text-lg tracking-[0.4em]"
              autoFocus
              required
            />
            {error ? (
              <div
                role="alert"
                className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {error}
              </div>
            ) : null}
            <Button type="submit" className="w-full" disabled={busy || code.length !== 6}>
              {busy ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                  Verifying…
                </>
              ) : (
                'Verify and finish setup'
              )}
            </Button>
          </form>
        </>
      ) : null}

      {!setup && error ? (
        <div role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      ) : null}
    </div>
  );
}
