'use client';

import type { Address, Cart } from '@repo/types';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Section, InlineAction, STEP_HEADING_ID } from './CheckoutUI';
import { CheckoutReviewItems } from './CheckoutReviewItems';

/**
 * Step 4 — review.
 *
 * The last chance to check what was chosen, so every decision made earlier is
 * restated with the one control that matters next to it: a text "Change" that
 * jumps back to the step that owns it. Nothing here edits anything in place.
 */

interface CheckoutReviewStepProps {
  cart: Cart | null | undefined;
  address: Partial<Address> | null | undefined;
  deliveryWindow: string | null;
  paymentMethod: 'online' | 'cod';
  giftMessage: string;
  onGiftMessageChange: (value: string) => void;
  onEditAddress: () => void;
  onEditPayment: () => void;
}

export function CheckoutReviewStep({
  cart,
  address,
  deliveryWindow,
  paymentMethod,
  giftMessage,
  onGiftMessageChange,
  onEditAddress,
  onEditPayment,
}: CheckoutReviewStepProps) {
  return (
    <Section labelledBy={STEP_HEADING_ID} flush>
      {cart ? (
        <div className="px-4">
          <CheckoutReviewItems cart={cart} />
        </div>
      ) : null}

      <dl className="border-t border-border/70">
        <div className="flex items-start gap-3 px-4 py-3.5">
          <dt className="w-20 shrink-0 text-[13px] text-surface-ink-muted">Deliver to</dt>
          <dd className="min-w-0 flex-1 text-[14px]">
            <span className="font-semibold text-surface-ink">{address?.fullName}</span>
            <span className="mt-0.5 block leading-snug text-surface-ink-muted">
              {address?.line1}
              {address?.line2 ? `, ${address.line2}` : ''}, {address?.city}, {address?.state}{' '}
              {address?.postalCode}
            </span>
            {deliveryWindow ? (
              <span className="mt-0.5 block text-surface-ink-muted">
                Arrives by {deliveryWindow}
              </span>
            ) : null}
          </dd>
          <InlineAction onClick={onEditAddress}>Change</InlineAction>
        </div>

        <div className="flex items-start gap-3 border-t border-border/70 px-4 py-3.5">
          <dt className="w-20 shrink-0 text-[13px] text-surface-ink-muted">Payment</dt>
          <dd className="min-w-0 flex-1 text-[14px] font-medium text-surface-ink">
            {paymentMethod === 'cod'
              ? 'Cash on delivery'
              : 'Pay online (UPI, cards, net banking)'}
          </dd>
          <InlineAction onClick={onEditPayment}>Change</InlineAction>
        </div>
      </dl>

      <div className="space-y-1.5 border-t border-border/70 px-4 pb-4 pt-3.5">
        <Label htmlFor="checkout-gift-message">Gift message (optional)</Label>
        <Input
          id="checkout-gift-message"
          value={giftMessage}
          onChange={(e) => onGiftMessageChange(e.target.value)}
        />
      </div>
    </Section>
  );
}
