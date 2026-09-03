'use client';

import { useMemo, useState } from 'react';
import { Check, Eye, EyeOff, X } from 'lucide-react';
import { Input } from '@repo/ui/input';

export const ADMIN_PASSWORD_MIN_LENGTH = 12;

interface PasswordFieldsProps {
  password: string;
  confirmPassword: string;
  onPasswordChange: (value: string) => void;
  onConfirmChange: (value: string) => void;
  /** Names/email to warn about locally, mirroring the server-side policy. */
  identifiers?: (string | undefined)[];
  autoFocus?: boolean;
}

/**
 * New-password entry with live requirement feedback.
 *
 * The checks here mirror the server policy but never replace it — the API
 * validates independently, and its message wins on submit. This exists so the
 * user learns the rules while typing instead of by rejection, and it
 * deliberately does not impose composition rules the server does not have.
 */
export function PasswordFields({
  password,
  confirmPassword,
  onPasswordChange,
  onConfirmChange,
  identifiers = [],
  autoFocus,
}: PasswordFieldsProps) {
  const [reveal, setReveal] = useState(false);

  const checks = useMemo(() => {
    const normalized = password.toLowerCase().replace(/[^a-z0-9]/g, '');
    const containsIdentifier = identifiers
      .filter((v): v is string => Boolean(v && v.length >= 3))
      .some((v) => normalized.includes(v.toLowerCase().replace(/[^a-z0-9]/g, '')));

    return [
      {
        label: `At least ${ADMIN_PASSWORD_MIN_LENGTH} characters`,
        ok: password.length >= ADMIN_PASSWORD_MIN_LENGTH,
      },
      { label: 'Not a common password', ok: password.length > 0 && !isObviouslyWeak(password) },
      { label: 'Does not contain your name or email', ok: password.length > 0 && !containsIdentifier },
    ];
  }, [password, identifiers]);

  const mismatch = confirmPassword.length > 0 && password !== confirmPassword;

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <label htmlFor="new-password" className="block text-sm font-medium">
          New password
        </label>
        <div className="relative">
          <Input
            id="new-password"
            type={reveal ? 'text' : 'password'}
            value={password}
            onChange={(e) => onPasswordChange(e.target.value)}
            autoComplete="new-password"
            className="pr-10"
            autoFocus={autoFocus}
            required
          />
          <button
            type="button"
            onClick={() => setReveal((v) => !v)}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
            aria-label={reveal ? 'Hide password' : 'Show password'}
          >
            {reveal ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          A memorable phrase of a few words beats a short complicated one. Password managers are
          welcome — paste away.
        </p>
      </div>

      <ul className="space-y-1 text-xs">
        {checks.map((check) => (
          <li
            key={check.label}
            className={check.ok ? 'flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400' : 'flex items-center gap-1.5 text-muted-foreground'}
          >
            {check.ok ? (
              <Check className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <X className="h-3.5 w-3.5 opacity-40" aria-hidden />
            )}
            {check.label}
          </li>
        ))}
      </ul>

      <div className="space-y-1.5">
        <label htmlFor="confirm-password" className="block text-sm font-medium">
          Confirm new password
        </label>
        <Input
          id="confirm-password"
          type={reveal ? 'text' : 'password'}
          value={confirmPassword}
          onChange={(e) => onConfirmChange(e.target.value)}
          autoComplete="new-password"
          aria-invalid={mismatch}
          required
        />
        {mismatch ? (
          <p className="text-xs text-destructive">Both passwords must match.</p>
        ) : null}
      </div>
    </div>
  );
}

const WEAK = [
  'password',
  'admin',
  'welcome',
  'qwerty',
  'letmein',
  'changeme',
  'khilona',
  'toyecom',
  '123456',
];

function isObviouslyWeak(password: string): boolean {
  const normalized = password.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (/^(.)\1+$/.test(password)) return true;
  return WEAK.some((weak) => normalized === weak || normalized.startsWith(weak));
}

/** Shared readiness check used by the pages that embed these fields. */
export function passwordPairReady(password: string, confirmPassword: string): boolean {
  return (
    password.length >= ADMIN_PASSWORD_MIN_LENGTH &&
    password === confirmPassword &&
    !isObviouslyWeak(password)
  );
}
