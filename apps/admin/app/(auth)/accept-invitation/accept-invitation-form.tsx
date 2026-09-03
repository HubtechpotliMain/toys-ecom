'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { AuthShell } from '@/components/auth/auth-shell';
import { PasswordFields, passwordPairReady } from '@/components/auth/password-fields';
import { acceptInvitation, inspectInvitation, type InvitationDetails } from '@/lib/auth';

/**
 * Invitation acceptance.
 *
 * Setting the password does NOT sign the user in — it makes the account able to
 * authenticate. They then go through the ordinary sign-in flow, which routes
 * them into mandatory two-factor enrolment. Keeping the two separate means an
 * invitation link on its own can never produce a session.
 */
export default function AcceptInvitationForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [invitation, setInvitation] = useState<InvitationDetails | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) {
      setLoadError('This link is missing its invitation token.');
      return;
    }
    let cancelled = false;
    inspectInvitation(token)
      .then((data) => !cancelled && setInvitation(data))
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'This invitation link is invalid, expired, or already used.',
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await acceptInvitation(token, password);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to set your password.');
    } finally {
      setBusy(false);
    }
  };

  if (loadError) {
    return (
      <AuthShell
        title="Invitation unavailable"
        description="This link cannot be used."
        footer={
          <Link href="/login" className="text-muted-foreground underline-offset-4 hover:underline">
            Go to sign in
          </Link>
        }
      >
        <div role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {loadError}
        </div>
        <p className="mt-4 text-sm text-muted-foreground">
          Invitation links expire after a few days and can be used only once. Ask a Super Admin to
          send you a new one.
        </p>
      </AuthShell>
    );
  }

  if (done) {
    return (
      <AuthShell title="Password set" description="One more step to finish setting up your account.">
        <div className="space-y-4 text-sm">
          <div className="flex items-start gap-3 rounded-md border border-emerald-300 bg-emerald-50 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/40">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400"
              aria-hidden
            />
            <p className="text-emerald-950 dark:text-emerald-100">
              Your password is set. Sign in now and you will be guided through setting up
              two-factor authentication, which is required for every administrator.
            </p>
          </div>
          <Button className="w-full" onClick={() => router.push('/login')}>
            Continue to sign in
          </Button>
        </div>
      </AuthShell>
    );
  }

  if (!invitation) {
    return (
      <AuthShell title="Accept your invitation">
        <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
          Checking your invitation…
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={`Welcome, ${invitation.firstName}`}
      description="Choose a password for your administrator account."
    >
      <dl className="mb-5 space-y-1 rounded-md border bg-muted/40 p-3 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Email</dt>
          <dd className="font-medium">{invitation.email}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Role</dt>
          <dd className="font-medium">{invitation.roleName}</dd>
        </div>
      </dl>

      <form onSubmit={submit} className="space-y-4">
        <PasswordFields
          password={password}
          confirmPassword={confirmPassword}
          onPasswordChange={setPassword}
          onConfirmChange={setConfirmPassword}
          identifiers={[invitation.firstName, invitation.lastName, invitation.email.split('@')[0]]}
          autoFocus
        />

        {error ? (
          <div role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        ) : null}

        <Button
          type="submit"
          className="w-full"
          disabled={busy || !passwordPairReady(password, confirmPassword)}
        >
          {busy ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
              Setting your password…
            </>
          ) : (
            'Set password'
          )}
        </Button>
      </form>
    </AuthShell>
  );
}
