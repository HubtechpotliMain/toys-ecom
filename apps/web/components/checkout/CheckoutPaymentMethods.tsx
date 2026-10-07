'use client';

import { Lock } from 'lucide-react';
import { ChoiceRow, RowList, RowMeta } from './CheckoutUI';
import { cn } from '@/lib/utils';

/**
 * Presentation-only payment-method selector.
 *
 * This component owns no payment behaviour whatsoever. It renders two choices
 * and calls `onChange` with the same `'online' | 'cod'` value the checkout store
 * already stores — the Cashfree call, the COD confirmation and every amount are
 * untouched upstream.
 *
 * The rails listed under "Pay online" (UPI, cards, net banking, wallets) are
 * descriptive labels for what Cashfree's own hosted checkout offers after the
 * customer continues. They are deliberately NOT buttons: a tappable "Google Pay"
 * here would promise a direct integration that does not exist, and a shopper who
 * taps it and lands on a generic payment page has been misled.
 *
 * Visual hierarchy, top to bottom: the two methods are the decision and carry
 * all the weight; the rails are a quiet caption underneath the selected one; the
 * processor note is the smallest thing on the screen. Anything that reversed
 * that order would make a list of logos look like the choice being asked for.
 */

export type CheckoutPaymentMethod = 'online' | 'cod';

interface CheckoutPaymentMethodsProps {
  value: CheckoutPaymentMethod;
  onChange: (value: CheckoutPaymentMethod) => void;
  /**
   * Extra charge for choosing COD, already computed upstream. Pass `null` when
   * there is none — the copy then states that plainly instead of staying silent,
   * because an unexplained blank is where shoppers assume a hidden fee.
   */
  codFee?: string | null;
  className?: string;
}

/** The rails Cashfree presents on its hosted checkout, as plain descriptive text. */
const ONLINE_RAILS = ['UPI', 'Cards', 'Net banking', 'Wallets'] as const;

export function CheckoutPaymentMethods({
  value,
  onChange,
  codFee,
  className,
}: CheckoutPaymentMethodsProps) {
  return (
    <div className={cn(className)} role="radiogroup" aria-label="Payment method">
      <RowList>
        <ChoiceRow
          name="payment-method"
          value="online"
          checked={value === 'online'}
          onSelect={() => onChange('online')}
          title={
            <span className="flex flex-wrap items-center gap-2">
              Pay online
              <span className="rounded-full bg-joy-100 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-joy-800">
                Recommended
              </span>
            </span>
          }
        >
          {/* Level 2: the rails. One quiet line, middot-separated — not four
              tiles competing with the two rows that are the actual choice. */}
          <RowMeta>{ONLINE_RAILS.join(' · ')}</RowMeta>
          {value === 'online' ? (
            <RowMeta className="text-surface-ink-muted/80">
              You&rsquo;ll pick your exact method on the secure Cashfree page.
            </RowMeta>
          ) : null}
        </ChoiceRow>

        <ChoiceRow
          name="payment-method"
          value="cod"
          checked={value === 'cod'}
          onSelect={() => onChange('cod')}
          title="Cash on delivery"
          trailing={
            codFee ? (
              <span className="text-[13px] font-semibold tabular-nums text-surface-ink">
                +{codFee}
              </span>
            ) : null
          }
        >
          <RowMeta>Pay when your order arrives</RowMeta>
          <RowMeta className="text-surface-ink-muted/80">
            {/* Only ever the real figure handed down from the cart. */}
            {codFee ? `${codFee} additional charge` : 'No additional payment fee'}
          </RowMeta>
        </ChoiceRow>
      </RowList>

      {/* Level 3. Trust is carried by the clean figures above it; this is a
          footnote, not a banner. */}
      <p className="flex items-start gap-1.5 px-4 pt-3 text-[12px] leading-snug text-surface-ink-muted">
        <Lock className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
        {/* Accurate for the integration that actually exists: the card details
            are entered on Cashfree's page, never on ours. */}
        <span>Secured by Cashfree. We never see or store your card details.</span>
      </p>
    </div>
  );
}
