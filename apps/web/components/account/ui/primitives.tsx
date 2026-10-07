import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/*
 * The account design system.
 *
 * Three containers exist in this area and no others:
 *
 *   nothing     the default. A heading, some rows, and whitespace between
 *               sections. Most of the account is built from this.
 *   Panel       one hairline-bordered surface, used when a set of rows has
 *               to read as a single tappable list (navigation groups, order
 *               lists, saved addresses).
 *   Highlight   a tinted block, used at most once per screen for the single
 *               thing that screen is about (the loyalty balance, an order's
 *               live status).
 *
 * Everything else is typography and spacing. `cn` here is a plain join with
 * no tailwind-merge (lib/format.ts), so every helper below emits exactly one
 * class per CSS property and callers extend rather than override.
 */

/** Hairline surface. The only bordered box in the account area. */
export function Panel({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn('overflow-hidden rounded-xl border border-border/70 bg-card', className)}>
      {children}
    </div>
  );
}

interface PageIntroProps {
  title: string;
  description?: string;
  /** Mobile-only "back to" link. Sub-pages point at /account, which is the
   *  navigation hub below `lg` (there is no sidebar there by design). */
  backHref?: string;
  backLabel?: string;
  /** Trailing action, e.g. a primary button. Wraps under the title on phones. */
  action?: React.ReactNode;
}

export function PageIntro({ title, description, backHref, backLabel = 'Account', action }: PageIntroProps) {
  return (
    <header className="mb-5 sm:mb-7">
      {backHref && (
        <Link
          href={backHref}
          className="-ml-2 inline-flex min-h-[2.75rem] items-center gap-1 rounded px-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 lg:hidden"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          {backLabel}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-[1.5rem] font-semibold leading-tight tracking-tight text-foreground sm:text-[1.75rem]">
            {title}
          </h1>
          {description && (
            <p className="mt-1 max-w-prose text-sm text-muted-foreground">{description}</p>
          )}
        </div>
        {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
      </div>
    </header>
  );
}

interface SectionProps {
  title: string;
  /** Small right-aligned link, e.g. "See all". */
  actionLabel?: string;
  actionHref?: string;
  /** Renders the title as a quiet uppercase group label instead of a heading. */
  quiet?: boolean;
  description?: string;
  className?: string;
  children: React.ReactNode;
}

export function Section({
  title,
  actionLabel,
  actionHref,
  quiet,
  description,
  className,
  children,
}: SectionProps) {
  return (
    <section className={cn('min-w-0', className)}>
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        <h2
          className={cn(
            'min-w-0 truncate',
            quiet
              ? 'text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted-foreground'
              : 'text-base font-semibold tracking-tight text-foreground',
          )}
        >
          {title}
        </h2>
        {actionLabel && actionHref && (
          <Link
            href={actionHref}
            className="-my-3 shrink-0 rounded py-3 text-sm font-medium text-joy-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
          >
            {actionLabel}
          </Link>
        )}
      </div>
      {description && <p className="mb-3 text-sm text-muted-foreground">{description}</p>}
      {children}
    </section>
  );
}

/** Hairline-divided list. Wrap in `Panel` for a grouped navigation block. */
export function RowList({ className, children }: { className?: string; children: React.ReactNode }) {
  return <ul className={cn('divide-y divide-border/70', className)}>{children}</ul>;
}

interface RowLinkProps {
  href: string;
  label: string;
  icon?: LucideIcon;
  /** Right-hand value — a count, points, a date. */
  meta?: string | null;
  /** Second line under the label. */
  sublabel?: string | null;
  external?: boolean;
}

/**
 * The workhorse. 48px minimum height (`py-3` on a 24px line box) keeps every
 * destination inside the 44-48px touch-target guidance without inflating the
 * list into a stack of cards.
 */
export function RowLink({ href, label, icon: Icon, meta, sublabel, external }: RowLinkProps) {
  const inner = (
    <>
      {Icon && <Icon className="h-[1.125rem] w-[1.125rem] shrink-0 text-muted-foreground" aria-hidden />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-foreground">{label}</span>
        {sublabel && <span className="mt-0.5 block truncate text-xs text-muted-foreground">{sublabel}</span>}
      </span>
      {meta && (
        <span className="shrink-0 text-sm font-medium tabular-nums text-muted-foreground">{meta}</span>
      )}
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70" aria-hidden />
    </>
  );

  const className =
    'flex min-h-[3rem] items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-spark-500 active:bg-muted';

  return (
    <li className="min-w-0">
      {external ? (
        <a href={href} className={className} target="_blank" rel="noopener noreferrer">
          {inner}
        </a>
      ) : (
        <Link href={href} className={className}>
          {inner}
        </Link>
      )}
    </li>
  );
}

/** Non-navigating row: a label and a value, for read-only detail lists. */
export function DataRow({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex items-start justify-between gap-4 py-2.5 text-sm', className)}>
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right font-medium text-foreground">{children}</dd>
    </div>
  );
}

/**
 * A tinted block. Deliberately scarce — one per screen at most, reserved for
 * the single fact that screen exists to communicate.
 */
export function Highlight({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn('rounded-xl bg-spark-500/10 px-4 py-4 sm:px-5', className)}>{children}</div>
  );
}

interface AccountEmptyProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

/** Warm, quiet, no card — an empty screen should not look like a failure. */
export function AccountEmpty({ icon: Icon, title, description, action }: AccountEmptyProps) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {Icon && (
        <span className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-muted text-muted-foreground">
          <Icon className="h-6 w-6" aria-hidden />
        </span>
      )}
      <p className="text-base font-semibold text-foreground">{title}</p>
      {description && (
        <p className="mt-1.5 max-w-xs text-sm text-muted-foreground">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Inline, one line, with a retry — never a full-width red panel. */
export function InlineError({ message, children }: { message: string; children?: React.ReactNode }) {
  return (
    <p
      role="alert"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-ember-600/10 px-3 py-2 text-sm text-ember-700"
    >
      <span className="min-w-0">{message}</span>
      {children}
    </p>
  );
}
