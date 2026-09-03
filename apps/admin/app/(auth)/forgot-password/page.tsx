'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Loader2, MailCheck } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { AuthShell } from '@/components/auth/auth-shell';
import { requestAdminPasswordReset } from '@/lib/auth';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await requestAdminPasswordReset(email.trim());
      // The API answers identically whether or not the address exists, and so
      // does this screen — the flow must not confirm which emails are admins.
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send the reset email.');
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <AuthShell
        title="Check your email"
        footer={
          <Link href="/login" className="text-muted-foreground underline-offset-4 hover:underline">
            Back to sign in
          </Link>
        }
      >
        <div className="space-y-4 text-sm">
          <div className="flex items-start gap-3 rounded-md border bg-muted/40 p-3">
            <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
            <p>
              If <span className="font-medium">{email}</span> belongs to an administrator account, a
              password reset link is on its way. It can be used once and expires in an hour.
            </p>
          </div>
          <p className="text-muted-foreground">
            Resetting your password does not change your two-factor authentication — you will still
            need your authenticator app to sign in.
          </p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Reset your password"
      description="We'll email you a link to choose a new one."
      footer={
        <Link href="/login" className="text-muted-foreground underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="email" className="block text-sm font-medium">
            Email
          </label>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@khilonajunction.com"
            autoComplete="email"
            autoFocus
            required
          />
        </div>

        {error ? (
          <div role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        ) : null}

        <Button type="submit" className="w-full" disabled={busy || !email.includes('@')}>
          {busy ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
              Sending…
            </>
          ) : (
            'Send reset link'
          )}
        </Button>
      </form>
    </AuthShell>
  );
}
