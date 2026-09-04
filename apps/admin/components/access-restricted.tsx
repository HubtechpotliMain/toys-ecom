'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ShieldOff } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/utils';

export interface AccessRestrictedProps {
  /** Optional section name, e.g. "Roles & Permissions". Never a permission slug. */
  section?: string;
  className?: string;
}

/**
 * Shown when an authenticated administrator reaches something their role does
 * not cover.
 *
 * Deliberately says nothing useful to an attacker: no permission slug, no role
 * name, no hint about what would grant access, no stack trace. It only tells an
 * ordinary colleague what happened and gives them a way out, so a mis-shared
 * link produces a calm dead end rather than a broken screen or a redirect loop
 * back through the login form.
 */
export function AccessRestricted({ section, className }: AccessRestrictedProps) {
  const router = useRouter();

  return (
    <div
      className={cn(
        'mx-auto max-w-lg rounded-[14px] border border-black/[0.06] bg-card px-8 py-12 text-center shadow-soft',
        className,
      )}
      role="alert"
    >
      <span className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <ShieldOff className="h-5 w-5" />
      </span>
      <h2 className="font-display text-xl font-bold tracking-tight text-foreground">
        Access Restricted
      </h2>
      <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
        You don&rsquo;t have permission to access
        {section ? ` ${section}` : ' this section'} with your current administrator role.
      </p>
      <p className="mx-auto mt-1.5 max-w-sm text-xs text-muted-foreground">
        If you need it, ask a Super Admin to review your role.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button size="sm" asChild>
          <Link href="/dashboard">Go to Dashboard</Link>
        </Button>
        <Button size="sm" variant="outline" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4" />
          Go Back
        </Button>
      </div>
    </div>
  );
}
