'use client';

import { Check, Pencil, Truck } from 'lucide-react';
import { formatPrice, parseMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Section, InlineAction, STEP_HEADING_ID } from './CheckoutUI';

/**
 * Step 2 — delivery.
 *
 * There is exactly one shipping option, so this is a statement of fact, not a
 * choice: no radio, because a control the shopper cannot change is a lie about
 * what the page does. The previous version wrapped the same single fact in an
 * orange-bordered box inside a card inside the page — three surfaces to say
 * "standard delivery, free".
 *
 * Every value is handed in already resolved. The amount, the date and the
 * serviceability behind them are decided by the API.
 */

interface CheckoutDeliveryStepProps {
  /** Shipping charge as the validation returned it, or null before it exists. */
  shippingAmount: string | null | undefined;
  /** Pre-formatted delivery date, or null when the API has not committed to one. */
  deliveryWindow: string | null;
  city?: string | null;
  postalCode?: string | null;
  onChangeAddress: () => void;
}

const GUARANTEES = ['Tracked', 'Insured', 'Updates by email & SMS'] as const;

export function CheckoutDeliveryStep({
  shippingAmount,
  deliveryWindow,
  city,
  postalCode,
  onChangeAddress,
}: CheckoutDeliveryStepProps) {
  const free = parseMoney(shippingAmount ?? '0') === 0;

  return (
    <Section
      labelledBy={STEP_HEADING_ID}
      action={
        <InlineAction icon={Pencil} onClick={onChangeAddress}>
          Change address
        </InlineAction>
      }
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-mist text-joy-700">
          <Truck className="h-[18px] w-[18px]" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[15px] font-semibold text-surface-ink">Standard delivery</p>
            <p
              className={cn(
                'shrink-0 text-[15px] font-semibold tabular-nums',
                free ? 'text-forest-600' : 'text-surface-ink',
              )}
            >
              {free ? 'FREE' : formatPrice(shippingAmount ?? '0')}
            </p>
          </div>

          <p className="mt-1 text-[14px] leading-snug text-surface-ink-muted">
            {deliveryWindow ? (
              <>
                Arrives by <span className="font-semibold text-surface-ink">{deliveryWindow}</span>
              </>
            ) : (
              'Delivery date will be confirmed after availability is checked'
            )}
            {postalCode ? (
              <>
                {' · to '}
                {city ? `${city}, ` : ''}
                {postalCode}
              </>
            ) : null}
          </p>

          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-surface-ink-muted">
            {GUARANTEES.map((item) => (
              <li key={item} className="flex items-center gap-1">
                <Check className="h-3.5 w-3.5 shrink-0 text-forest-600" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Section>
  );
}
