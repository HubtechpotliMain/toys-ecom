'use client';

import type { ComponentType } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { formatPrice } from '@/lib/format';
import { StickyBar, StickyBarTotal } from './CheckoutUI';
import { cn } from '@/lib/utils';

/**
 * The checkout action row, in its two forms.
 *
 * Below `sm` it is fixed to the bottom of the viewport; from `sm` up it sits in
 * the flow at the end of the step. Only one is ever rendered to the eye, but
 * both are in the DOM so the markup stays static across breakpoints.
 *
 * The bar is fully opaque on purpose. It overlays the site's own mobile bottom
 * nav, and a translucent bar let that nav's icons ghost through the checkout's
 * most important control.
 *
 * It owns nothing: the label, the busy state and both handlers come from the
 * shell, which is where the checkout's actual behaviour lives.
 */

interface CheckoutActionBarProps {
  label: string;
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }> | null;
  busy: boolean;
  /** Hidden on the first step, where there is nowhere to go back to. */
  showBack: boolean;
  onBack: () => void;
  onNext: () => void;
  /** Payable amount, exactly as the shell resolved it. Never recomputed here. */
  total: string;
  /**
   * True when the button label already names the amount. The separate total
   * block is then dropped: printing it twice is noise, and at 360px the extra
   * column is what pushes the row into a horizontal overflow.
   */
  labelStatesTotal: boolean;
  /** The trailing chevron belongs on "Continue", not on a final pay action. */
  showChevron: boolean;
}

export function CheckoutActionBar({
  label,
  icon: Icon,
  busy,
  showBack,
  onBack,
  onNext,
  total,
  labelStatesTotal,
  showChevron,
}: CheckoutActionBarProps) {
  const iconNode = Icon ? (
    <Icon className={cn('h-4 w-4 shrink-0', busy ? 'animate-spin' : null)} aria-hidden />
  ) : null;

  return (
    <>
      {/* Tablet and up. */}
      <div className="hidden gap-3 pt-1 sm:flex">
        {showBack ? (
          <Button type="button" variant="outline" className="min-h-12" onClick={onBack}>
            Back
          </Button>
        ) : null}
        <Button
          type="button"
          className="min-h-12 flex-1 bg-spark-500 text-surface-ink hover:bg-spark-600"
          disabled={busy}
          aria-busy={busy}
          onClick={onNext}
        >
          {iconNode ? <span className="mr-2 flex">{iconNode}</span> : null}
          {label}
          {showChevron ? <ChevronRight className="ml-1 h-4 w-4 shrink-0" aria-hidden /> : null}
        </Button>
      </div>

      {/* Phone. Same shell as the cart's bar, so the two never drift in height
          — `BottomChromeSpacer` reserves one figure for both. */}
      <StickyBar className="sm:hidden">
        {showBack ? (
          <button
            type="button"
            onClick={onBack}
            className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-button border border-border text-surface-ink transition-colors hover:bg-surface-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden />
            <span className="sr-only">Back</span>
          </button>
        ) : null}

        {!labelStatesTotal ? <StickyBarTotal value={formatPrice(total)} /> : null}

        <Button
          type="button"
          className="h-[52px] min-w-0 flex-1 bg-spark-500 px-3 text-[15px] font-semibold text-surface-ink hover:bg-spark-600"
          disabled={busy}
          aria-busy={busy}
          onClick={onNext}
        >
          {iconNode ? <span className="mr-1.5 flex">{iconNode}</span> : null}
          <span className="truncate">{label}</span>
          {showChevron ? <ChevronRight className="ml-1 h-4 w-4 shrink-0" aria-hidden /> : null}
        </Button>
      </StickyBar>
    </>
  );
}
