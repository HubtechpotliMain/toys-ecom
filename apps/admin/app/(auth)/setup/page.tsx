'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Loader2, ShieldQuestion } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { AuthShell } from '@/components/auth/auth-shell';
import { PasswordFields, passwordPairReady } from '@/components/auth/password-fields';
import { apiClient } from '@/lib/api-client';
import { getBootstrapStatus } from '@/lib/auth';

/**
 * One-time creation of the first Super Admin.
 *
 * This is not registration. The API refuses the call outright once any
 * administrator account exists, and additionally requires the server-side
 * `ADMIN_BOOTSTRAP_TOKEN` — so the page is inert on any deployment that has
 * already been set up, whoever opens it.
 */
export default function SetupPage() {
  const router = useRouter();
  const [status, setStatus] = useState<{ available: boolean; alreadyInitialised: boolean } | null>(
    null,
  );
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    getBootstrapStatus()
      .then(setStatus)
      .catch(() => setStatus({ available: false, alreadyInitialised: true }));
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiClient.post('/auth/bootstrap', {
        email: email.trim(),
        password,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        token: token.trim(),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create the first administrator.');
    } finally {
      setBusy(false);
    }
  };

  if (!status) {
    return (
      <AuthShell title="First-time setup">
        <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
          Checking…
        </div>
      </AuthShell>
    );
  }

  if (done) {
    return (
      <AuthShell title="Super Admin created">
        <div className="space-y-4 text-sm">
          <div className="flex items-start gap-3 rounded-md border border-emerald-300 bg-emerald-50 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/40">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400"
              aria-hidden
            />
            <div className="text-emerald-950 dark:text-emerald-100">
              <p className="font-medium">Your account is ready.</p>
              <p>
                Sign in now — you will be guided through setting up two-factor authentication, which
                is required even for the Super Admin.
              </p>
            </div>
          </div>
          <p className="text-muted-foreground">
            Remove <code className="rounded bg-muted px-1 font-mono">ADMIN_BOOTSTRAP_TOKEN</code>{' '}
            from your server environment now. It is no longer needed.
          </p>
          <Button className="w-full" onClick={() => router.push('/login')}>
            Continue to sign in
          </Button>
        </div>
      </AuthShell>
    );
  }

  if (!status.available) {
    return (
      <AuthShell
        title="Setup unavailable"
        footer={
          <Link href="/login" className="text-muted-foreground underline-offset-4 hover:underline">
            Go to sign in
          </Link>
        }
      >
        <div className="flex items-start gap-3 rounded-md border bg-muted/40 p-3 text-sm">
          <ShieldQuestion className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
          <p>
            {status.alreadyInitialised
              ? 'This platform already has administrator accounts. Ask a Super Admin to invite you.'
              : 'First-time setup is not enabled on this server. Set ADMIN_BOOTSTRAP_TOKEN in the API environment to enable it.'}
          </p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create the first Super Admin"
      description="This can only be done once, before any administrator exists."
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="setup-first" className="block text-sm font-medium">
              First name
            </label>
            <Input
              id="setup-first"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              autoFocus
              required
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="setup-last" className="block text-sm font-medium">
              Last name
            </label>
            <Input
              id="setup-last"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="setup-email" className="block text-sm font-medium">
            Email
          </label>
          <Input
            id="setup-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="setup-token" className="block text-sm font-medium">
            Bootstrap token
          </label>
          <Input
            id="setup-token"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            autoComplete="off"
            className="font-mono text-sm"
            required
          />
          <p className="text-xs text-muted-foreground">
            The value of <code className="font-mono">ADMIN_BOOTSTRAP_TOKEN</code> from your API
            environment.
          </p>
        </div>

        <PasswordFields
          password={password}
          confirmPassword={confirmPassword}
          onPasswordChange={setPassword}
          onConfirmChange={setConfirmPassword}
          identifiers={[firstName, lastName, email.split('@')[0]]}
        />

        {error ? (
          <div role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        ) : null}

        <Button
          type="submit"
          className="w-full"
          disabled={
            busy ||
            !firstName.trim() ||
            !lastName.trim() ||
            !email.includes('@') ||
            !token.trim() ||
            !passwordPairReady(password, confirmPassword)
          }
        >
          {busy ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
              Creating…
            </>
          ) : (
            'Create Super Admin'
          )}
        </Button>
      </form>
    </AuthShell>
  );
}
