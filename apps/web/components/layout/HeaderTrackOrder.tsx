'use client';

import Link from 'next/link';
import { Truck } from 'lucide-react';

/**
 * Desktop header utility link — routes to the existing order-tracking flow
 * (apps/web/app/(content)/track-order). Text-with-icon, matching
 * HeaderLocationButton/HeaderSupport so the utility row reads as one family
 * rather than a mix of icon-only and labeled controls.
 */
export function HeaderTrackOrder({ className }: { className?: string }) {
  return (
    <Link
      href="/track-order"
      className={
        className ??
        'flex items-center gap-mp-2 text-mp-sm text-mp-text-secondary transition-colors duration-mp-instant hover:text-mp-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary'
      }
    >
      <Truck className="h-4 w-4 shrink-0" aria-hidden />
      <span>Track Order</span>
    </Link>
  );
}
