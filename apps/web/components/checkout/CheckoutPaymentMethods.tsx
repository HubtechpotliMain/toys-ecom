'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Banknote, Check, CreditCard, Landmark, Lock, Smartphone, Wallet } from 'lucide-react';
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
const ONLINE_RAILS = [
  { Icon: Smartphone, label: 'UPI', hint: 'GPay, PhonePe, Paytm & more' },
  { Icon: CreditCard, label: 'Cards', hint: 'Credit & debit' },
  { Icon: Landmark, label: 'Net banking', hint: 'All major banks' },
  { Icon: Wallet, label: 'Wallets', hint: 'Popular wallets' },
] as const;

export function CheckoutPaymentMethods({
  value,
  onChange,
  codFee,
  className,
}: CheckoutPaymentMethodsProps) {
  // Honours the OS "reduce motion" setting: the selection still animates its
  // colour, but nothing slides, scales or springs.
  const reduceMotion = useReducedMotion();

  const options = [
    {
      id: 'online' as const,
      Icon: Smartphone,
      title: 'Pay online',
      subtitle: 'Fast, secure payment via Cashfree',
      badge: 'Recommended',
    },
    {
      id: 'cod' as const,
      Icon: Banknote,
      title: 'Cash on delivery',
      subtitle: 'Pay when your order arrives',
      badge: null,
    },
  ];

  return (
    <div
      className={cn('space-y-3', className)}
      role="radiogroup"
      aria-label="Payment method"
    >
      {options.map(({ id, Icon, title, subtitle, badge }) => {
        const selected = value === id;
        return (
          <label
            key={id}
            className={cn(
              // min-h-[64px] keeps the whole card a comfortable touch target at
              // 360px, not just the radio dot.
              'group relative flex min-h-[64px] cursor-pointer items-start gap-3 rounded-friendly border-2 p-4',
              'transition-[border-color,background-color,box-shadow] duration-200',
              // The focus ring lives on the label because the real radio is
              // visually hidden — keyboard users must still see the selection move.
              'focus-within:outline-none focus-within:ring-2 focus-within:ring-joy-600 focus-within:ring-offset-2',
              selected
                ? 'border-joy-600 bg-joy-50/60 shadow-sm'
                : 'border-border bg-background hover:border-joy-300 hover:bg-muted/30',
            )}
          >
            {/* A real radio input, not a clickable div: arrow-key navigation,
                form semantics and screen-reader grouping all come for free. */}
            <input
              type="radio"
              name="payment-method"
              value={id}
              checked={selected}
              onChange={() => onChange(id)}
              className="sr-only"
            />

            <span
              className={cn(
                'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors duration-200',
                selected ? 'bg-joy-600 text-white' : 'bg-muted text-muted-foreground',
              )}
              aria-hidden
            >
              <Icon className="h-[18px] w-[18px]" />
            </span>

            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{title}</span>
                {badge ? (
                  <span className="rounded-full bg-joy-100 px-2 py-0.5 text-[11px] font-semibold text-joy-700">
                    {badge}
                  </span>
                ) : null}
              </span>
              <span className="mt-0.5 block text-sm text-muted-foreground">{subtitle}</span>

              {id === 'cod' ? (
                <span className="mt-1 block text-xs text-muted-foreground">
                  {/* Only ever the real figure handed down from the cart. */}
                  {codFee ? `${codFee} additional charge` : 'No additional payment fee'}
                </span>
              ) : null}

              {/* The rails expand only under the selected online option, so the
                  unselected state stays a clean two-card choice. */}
              <AnimatePresence initial={false}>
                {id === 'online' && selected ? (
                  <motion.span
                    key="rails"
                    className="block overflow-hidden"
                    initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                  >
                    <span className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {ONLINE_RAILS.map(({ Icon: RailIcon, label, hint }) => (
                        <span
                          key={label}
                          className="flex items-start gap-1.5 rounded-lg bg-background/70 p-2 ring-1 ring-border/60"
                        >
                          <RailIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-joy-700" aria-hidden />
                          <span className="min-w-0">
                            <span className="block text-xs font-medium leading-tight">{label}</span>
                            <span className="block text-[11px] leading-tight text-muted-foreground">
                              {hint}
                            </span>
                          </span>
                        </span>
                      ))}
                    </span>
                    <span className="mt-2 block text-[11px] text-muted-foreground">
                      You&rsquo;ll choose your exact method on the secure Cashfree page.
                    </span>
                  </motion.span>
                ) : null}
              </AnimatePresence>
            </span>

            {/* Selection indicator. The tick is the signal; the colour only
                reinforces it, so the state survives greyscale and colour blindness. */}
            <span
              className={cn(
                'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-200',
                selected ? 'border-joy-600 bg-joy-600' : 'border-muted-foreground/40',
              )}
              aria-hidden
            >
              <AnimatePresence>
                {selected ? (
                  <motion.span
                    initial={reduceMotion ? false : { scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={reduceMotion ? undefined : { scale: 0 }}
                    transition={{ duration: 0.15, ease: 'easeOut' }}
                    className="flex"
                  >
                    <Check className="h-3 w-3 text-white" strokeWidth={3} />
                  </motion.span>
                ) : null}
              </AnimatePresence>
            </span>
          </label>
        );
      })}

      <p className="flex items-center justify-center gap-1.5 pt-1 text-xs text-muted-foreground">
        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {/* Accurate for the integration that actually exists: the card details
            are entered on Cashfree's page, never on ours. */}
        Payments are processed securely by Cashfree. We never see or store your card details.
      </p>
    </div>
  );
}
