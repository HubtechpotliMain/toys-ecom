'use client';

import Link from 'next/link';
import { LifeBuoy } from 'lucide-react';

/**
 * Desktop header utility link to the existing help center
 * (apps/web/app/(content)/support). See HeaderTrackOrder for the shared
 * styling rationale.
 */
export function HeaderSupport({ className }: { className?: string }) {
  return (
    <Link
      href="/support"
      className={
        className ??
        'flex items-center gap-mp-2 text-mp-sm text-mp-text-secondary transition-colors duration-mp-instant hover:text-mp-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary'
      }
    >
      <LifeBuoy className="h-4 w-4 shrink-0" aria-hidden />
      <span>Support</span>
    </Link>
  );
}
