import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Lock } from 'lucide-react';
import { CheckoutShell } from '@/components/checkout/CheckoutShell';
import { CheckoutSkeleton } from '@/components/checkout/CheckoutSkeleton';

export const metadata: Metadata = {
  title: 'Checkout',
  description: 'Complete your toy order securely.',
};

export default function CheckoutPage() {
  return (
    <>
      {/*
        A slim lockup rather than the site-wide PageHeader. That header's 30px
        title, its subtitle and its 32px bottom margin cost roughly a fifth of a
        phone screen to repeat a word already in the browser tab — and it sat
        directly above the step heading, so the page opened with two headings
        and no content. The step heading is now the loudest thing on the page;
        this line only says where the shopper is and that it is safe.
      */}
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-[15px] font-semibold uppercase tracking-[0.1em] text-surface-ink-muted">
          Checkout
        </h1>
        <p className="flex items-center gap-1.5 text-[12px] font-medium text-surface-ink-muted">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Secure
        </p>
      </div>
      <Suspense fallback={<CheckoutSkeleton />}>
        <CheckoutShell />
      </Suspense>
    </>
  );
}
