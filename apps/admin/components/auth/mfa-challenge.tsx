'use client';

import { useState } from 'react';
import { Loader2, Smartphone } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { verifyMfaCode, verifyRecoveryCode, type AuthenticatedAdmin } from '@/lib/auth';
import { ApiError } from '@/lib/api-client';

interface MfaChallengeProps {
  mfaToken: string;
  email: string;
  onVerified: (admin: AuthenticatedAdmin) => void;
  onExpired: () => void;
}

/**
 * Second-factor prompt. Offers the authenticator code by default and a recovery
 * code as the fallback for a lost device — the two paths are deliberately
 * separate so a recovery code is a considered action, not something typed into
 * the same box by habit.
 */
export function MfaChallenge({ mfaToken, email, onVerified, onExpired }: MfaChallengeProps) {
  const [mode, setMode] = useState<'totp' | 'recovery'>('totp');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const admin =
        mode === 'totp'
          ? await verifyMfaCode(mfaToken, value.trim())
          : await verifyRecoveryCode(mfaToken, value.trim());
      onVerified(admin);
    } catch (err) {
      // A dead challenge means the five-minute window lapsed; send them back to
      // the password step rather than leaving them retrying a code that can
      // never succeed.
      if (err instanceof ApiError && /expired/i.test(err.message)) {
        onExpired();
        return;
      }
      setError(err instanceof Error ? err.message : 'Verification failed.');
      setValue('');
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (next: 'totp' | 'recovery') => {
    setMode(next);
    setValue('');
    setError(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-md border bg-muted/40 p-3">
        <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
        <div className="text-sm">
          <p className="font-medium">Two-factor authentication</p>
          <p className="text-muted-foreground">
            Signing in as <span className="font-medium text-foreground">{email}</span>
          </p>
        </div>
      </div>

      <form onSubmit={submit} className="space-y-3">
        {mode === 'totp' ? (
          <>
            <label htmlFor="mfa-code" className="block text-sm font-medium">
              Enter the 6-digit code from your authenticator app
            </label>
            <Input
              id="mfa-code"
              value={value}
              onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              className="text-center font-mono text-lg tracking-[0.4em]"
              autoFocus
              required
            />
          </>
        ) : (
          <>
            <label htmlFor="recovery-code" className="block text-sm font-medium">
              Enter one of your recovery codes
            </label>
            <Input
              id="recovery-code"
              value={value}
              onChange={(e) => setValue(e.target.value.toUpperCase().slice(0, 12))}
              autoComplete="off"
              placeholder="XXXXX-XXXXX"
              className="text-center font-mono tracking-widest"
              autoFocus
              required
            />
            <p className="text-xs text-muted-foreground">
              Each code works once. After signing in, set up your authenticator again from the
              security page.
            </p>
          </>
        )}

        {error ? (
          <div
            role="alert"
            className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {error}
          </div>
        ) : null}

        <Button
          type="submit"
          className="w-full"
          disabled={busy || (mode === 'totp' ? value.length !== 6 : value.length < 8)}
        >
          {busy ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
              Verifying…
            </>
          ) : (
            'Verify and sign in'
          )}
        </Button>
      </form>

      <button
        type="button"
        onClick={() => switchMode(mode === 'totp' ? 'recovery' : 'totp')}
        className="w-full text-center text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        {mode === 'totp' ? "I don't have my phone — use a recovery code" : 'Use my authenticator app instead'}
      </button>
    </div>
  );
}
