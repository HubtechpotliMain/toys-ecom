'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * The checkout design system.
 *
 * Shared by the whole purchase journey — the cart page included, since a
 * shopper crossing from /cart to /checkout should not see the furniture change
 * under them. The file keeps its checkout name because checkout is where the
 * system was designed; both routes live in the same (checkout) group.
 *
 * Every step is built from these primitives and nothing else.
 * The rule that holds the whole thing together: **one container level.** A
 * `Section` is the only element allowed to draw a surface. Everything inside it
 * is separated by rules, spacing and type weight — never by another box.
 *
 * On phones a section is a full-bleed white band with hairline rules, sitting
 * on the warm page background. From `sm` up it becomes a rounded panel. That is
 * the entire responsive story for the shell; the content inside never changes
 * shape, only the gutters around it.
 *
 * Presentation only. No component in this file reads or writes checkout state.
 */

/* -------------------------------------------------------------------------- */
/* Section                                                                     */
/* -------------------------------------------------------------------------- */

interface SectionProps {
  /**
   * Omit when the step heading above already names this section. Checkout has
   * one section per step, so a titled section under a step called "Delivery"
   * printed the word twice in two different sizes — the exact kind of filler
   * that makes a page feel generated rather than written. Pass `labelledBy`
   * instead and the step heading becomes this section's accessible name.
   */
  title?: string;
  /** Id of the heading that names this section when `title` is omitted. */
  labelledBy?: string;
  /** Rendered to the right of the title — a text action, never a button block. */
  action?: ReactNode;
  /** One line under the title. Use for context, never for instructions. */
  hint?: string;
  children: ReactNode;
  className?: string;
  /** Removes the body padding so a list can run edge to edge inside the band. */
  flush?: boolean;
}

export function Section({
  title,
  labelledBy,
  action,
  hint,
  children,
  className,
  flush,
}: SectionProps) {
  const hasHeader = !!title || !!action;

  return (
    <section
      aria-labelledby={!title && labelledBy ? labelledBy : undefined}
      className={cn(
        // Full-bleed band on phones: the page gutter is 16px (container px-4),
        // so -mx-4 lets the white surface reach both edges while the content
        // keeps its gutter. One border, top and bottom only — no corners to
        // stack against the next section.
        '-mx-4 border-y border-border/70 bg-surface-snow sm:mx-0 sm:rounded-friendly sm:border',
        className,
      )}
    >
      {hasHeader ? (
        <header
          className={cn(
            'flex items-baseline justify-between gap-3 px-4 pt-4',
            flush ? 'pb-3' : 'pb-1',
          )}
        >
          {title ? (
            <h2 className="text-[17px] font-semibold leading-tight tracking-[-0.01em] text-surface-ink">
              {title}
            </h2>
          ) : (
            <span />
          )}
          {action}
        </header>
      ) : null}
      {hint ? (
        <p className="px-4 pb-1 text-[13px] leading-snug text-surface-ink-muted">{hint}</p>
      ) : null}
      <div className={flush ? (hasHeader ? 'pb-1' : 'py-1') : cn('px-4 pb-4', hasHeader ? 'pt-3' : 'pt-4')}>
        {children}
      </div>
    </section>
  );
}

/** The step heading rendered by `CheckoutProgress`; sections point at it. */
export const STEP_HEADING_ID = 'checkout-step-heading';

/* -------------------------------------------------------------------------- */
/* ChoiceRow                                                                   */
/* -------------------------------------------------------------------------- */

interface ChoiceRowProps {
  /** Radio group name. Real inputs, so arrow keys and forms work unaided. */
  name: string;
  value: string;
  checked: boolean;
  onSelect: () => void;
  title: ReactNode;
  /** Right-aligned on the title line — a price, a badge, a "FREE". */
  trailing?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/**
 * The single selection pattern used for addresses, delivery and payment.
 *
 * Selected state is carried by three things that survive greyscale: the filled
 * radio, a 3px accent bar down the leading edge, and a faint warm wash. There
 * is no border — the row below already draws a rule, and a second outline on
 * top of it is exactly the doubled-edge look this redesign exists to remove.
 */
export function ChoiceRow({
  name,
  value,
  checked,
  onSelect,
  title,
  trailing,
  children,
  className,
}: ChoiceRowProps) {
  return (
    <label
      className={cn(
        // 56px floor, and the whole row is the hit area — not just the dot.
        'relative flex min-h-[56px] cursor-pointer items-start gap-3 px-4 py-3.5',
        'transition-colors duration-200',
        checked ? 'bg-joy-50/70' : 'hover:bg-surface-mist/50',
        className,
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onSelect}
        className="peer sr-only"
      />
      {checked ? (
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 w-[3px] bg-joy-600 motion-safe:animate-[rise-in_200ms_ease-out]"
        />
      ) : null}

      <RadioDot checked={checked} />

      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0 text-[15px] font-semibold leading-snug text-surface-ink">
            {title}
          </span>
          {trailing ? <span className="shrink-0 text-right">{trailing}</span> : null}
        </span>
        {children}
      </span>
    </label>
  );
}

/**
 * The focus ring lives on the dot rather than on the whole row.
 *
 * The real radio is `sr-only`, so something visible has to carry focus. A ring
 * around the entire 56px row also fires when the row is *clicked* — the ring
 * then sits around the shopper's current selection for the rest of the step,
 * which reads as an error state. `peer-focus` (not `peer-focus-visible`) is
 * deliberate: it is supported everywhere, so the indicator is never missing,
 * and on a contained 18px control it is quiet enough to leave on.
 */
function RadioDot({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-200',
        'peer-focus:ring-2 peer-focus:ring-spark-500 peer-focus:ring-offset-2',
        checked ? 'border-joy-600' : 'border-surface-ink-muted/45',
      )}
    >
      <span
        className={cn(
          'h-2 w-2 rounded-full bg-joy-600 transition-transform duration-200',
          checked ? 'scale-100' : 'scale-0',
        )}
      />
    </span>
  );
}

/** Hairline-separated stack. The only divider in the system. */
export function RowList({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('divide-y divide-border/70', className)}>{children}</div>;
}

/* -------------------------------------------------------------------------- */
/* Text                                                                        */
/* -------------------------------------------------------------------------- */

/** Secondary line inside a row. 13px, muted, tight. */
export function RowMeta({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('mt-0.5 block text-[13px] leading-[1.45] text-surface-ink-muted', className)}>
      {children}
    </span>
  );
}

/**
 * Inline text action — "Edit", "Change address", "Use a saved address".
 *
 * Styled as text, sized as a control: the 44px tap target is created with a
 * negative-margin padding box so it never adds visible height to the row.
 */
export function InlineAction({
  children,
  onClick,
  icon: Icon,
  className,
}: {
  children: ReactNode;
  onClick: () => void;
  icon?: React.ComponentType<{ className?: string }>;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'relative z-10 -my-2.5 -mr-2 inline-flex min-h-[44px] items-center gap-1.5 rounded-button px-2 py-2.5',
        'text-[13px] font-semibold text-joy-700',
        'transition-colors hover:bg-joy-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500',
        className,
      )}
    >
      {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" /> : null}
      {children}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Money                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * One line of the financial summary.
 *
 * `total` is deliberately the only variant with real weight. Everything else in
 * the summary is deliberately quiet so the amount the shopper is agreeing to
 * pay is the single loudest thing on the screen.
 */
export function MoneyRow({
  label,
  value,
  tone,
  total,
}: {
  label: ReactNode;
  value: ReactNode;
  tone?: 'credit' | 'muted';
  total?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex items-baseline justify-between gap-4',
        total ? 'pt-3 text-[17px] font-bold text-surface-ink' : 'text-[14px]',
      )}
    >
      <span className={total ? '' : 'text-surface-ink-muted'}>{label}</span>
      <span
        className={cn(
          'tabular-nums',
          total ? 'text-[19px] tracking-[-0.01em]' : 'font-medium',
          !total && tone === 'credit' ? 'text-forest-600' : null,
          !total && tone === 'muted' ? 'text-surface-ink-muted' : null,
        )}
      >
        {value}
      </span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* StickyBar                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Height of the fixed bottom bar, in rem: 12px top padding + a 52px control +
 * 12px bottom padding. `BottomChromeSpacer` reserves exactly this at the end of
 * the document, so the footer's last rows are never stranded behind it — keep
 * the two in step if this ever changes.
 */
export const STICKY_BAR_REM = 4.75;

/**
 * The fixed bottom action bar shared by /cart and /checkout.
 *
 * Opaque, not translucent: it overlays the site's own mobile bottom nav, and a
 * frosted bar let that nav's icons ghost through the single most important
 * control on the page. The bottom padding takes the larger of the home
 * indicator inset and 12px, so notched and flat phones both get a real gutter.
 */
export function StickyBar({
  children,
  className,
}: {
  children: ReactNode;
  /** Pass the breakpoint that hides it — `sm:hidden` or `lg:hidden`. */
  className?: string;
}) {
  return (
    <div
      className={cn(
        'fixed inset-x-0 bottom-0 z-sticky border-t border-border/70 bg-surface-snow',
        'px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-3',
        'shadow-[0_-10px_30px_-18px_rgba(17,24,39,0.45)]',
        className,
      )}
    >
      <div className="mx-auto flex max-w-lg items-center gap-2.5 lg:max-w-none">{children}</div>
    </div>
  );
}

/** The amount block inside a sticky bar. Label above, figure below. */
export function StickyBarTotal({
  label = 'Total',
  value,
  note,
}: {
  label?: string;
  value: string;
  note?: ReactNode;
}) {
  return (
    <div className="min-w-0 shrink-0">
      <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-surface-ink-muted">
        {label}
      </p>
      <p
        className="text-[18px] font-bold leading-tight tabular-nums text-surface-ink"
        aria-live="polite"
      >
        {value}
      </p>
      {note}
    </div>
  );
}
