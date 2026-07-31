import Link from 'next/link';
import { cn } from '@/lib/utils';
import {
  PromiseDecor,
  PromiseIllustration,
  PromiseRailTransition,
} from './promise/PromiseDecor';
import { PromisePlatforms } from './promise/PromisePlatforms';
import { PromiseStatIcon } from './promise/PromiseIcons';
import { PROMISE_COPY, PROMISE_STATS } from './promise/promise-data';

/**
 * The Khilona Junction Promise — compressed trust storytelling before testimonials.
 * Static; export kept as WhyKhilona for HomeSectionRenderer key stability.
 */
export function WhyKhilona() {
  return (
    <section
      aria-labelledby="khilona-promise-heading"
      className="relative overflow-hidden"
      style={{
        background: 'linear-gradient(180deg, #FFFBE8 0%, #FFF8DC 50%, #FFFBE8 100%)',
        color: '#0B1220',
      }}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 55% 35% at 50% 12%, rgba(255,212,0,0.12), transparent 68%)',
        }}
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -right-24 top-1/4 h-56 w-56 rounded-full bg-spark-500/10 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -left-20 bottom-1/3 h-48 w-48 rounded-full bg-spark-500/10 blur-3xl"
        aria-hidden
      />

      <PromiseDecor />

      <div className="relative z-[1] container mx-auto px-4 py-12 md:py-16 lg:py-20">
        {/* Title + illustration as one composition */}
        <header className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            <span className="mr-1.5 inline-block" aria-hidden>
              <svg className="inline h-3.5 w-5 align-[-1px]" viewBox="0 0 24 12" fill="none">
                <rect x="1" y="2" width="13" height="7" rx="1.5" fill="currentColor" opacity="0.7" />
                <path d="M14 4h4l3 3v2h-7V4z" fill="#FFD400" stroke="currentColor" strokeWidth="0.8" />
                <circle cx="5" cy="10" r="1.4" fill="currentColor" />
                <circle cx="11" cy="10" r="1.4" fill="currentColor" />
              </svg>
            </span>
            {PROMISE_COPY.eyebrow}
          </p>
          <h2
            id="khilona-promise-heading"
            className="mt-2.5 font-display text-3xl font-bold tracking-tight text-foreground md:text-4xl lg:text-[2.65rem]"
          >
            {PROMISE_COPY.heading}
          </h2>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground md:text-lg">
            {PROMISE_COPY.subtitle}
          </p>
        </header>

        <PromiseIllustration className="mx-auto mt-6 max-w-3xl md:mt-8" />

        {/* Trust stats — icon + value + label, whitespace not rules */}
        <dl className="mx-auto mt-10 grid max-w-3xl grid-cols-2 gap-6 sm:grid-cols-4 sm:gap-4 md:mt-12">
          {PROMISE_STATS.map((stat) => (
            <div key={stat.label} className="flex flex-col items-center text-center">
              <span className="mb-2 flex h-9 w-9 items-center justify-center text-foreground">
                <PromiseStatIcon id={stat.icon} className="h-7 w-7" />
              </span>
              <dd className="font-display text-2xl font-bold tracking-tight text-foreground md:text-[1.75rem]">
                {stat.value}
              </dd>
              <dt className="mt-1 text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">
                {stat.label}
              </dt>
            </div>
          ))}
        </dl>

        <PromisePlatforms />

        {/* Final CTA */}
        <div className="mt-12 flex flex-col items-center text-center md:mt-14">
          <p className="font-display text-xl font-bold tracking-tight text-foreground md:text-2xl">
            {PROMISE_COPY.ctaHeading}
          </p>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground md:text-base">
            {PROMISE_COPY.ctaSubtitle}
          </p>
          <Link
            href={PROMISE_COPY.ctaHref}
            className={cn(
              'mt-5 inline-flex items-center justify-center rounded-full',
              'bg-spark-500 px-7 py-3 text-sm font-bold text-foreground',
              'shadow-soft transition-[transform,box-shadow,background-color] duration-200',
              'hover:bg-spark-400 hover:shadow-lift motion-safe:hover:-translate-y-0.5',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 focus-visible:ring-offset-2',
            )}
          >
            {PROMISE_COPY.ctaLabel}
          </Link>
        </div>

        <PromiseRailTransition />
      </div>
    </section>
  );
}
