import Link from 'next/link';
import { PremiumTrackDivider } from '@/components/content/premium-theme';
import { cn } from '@/lib/utils';
import { PromiseDecor, PromiseIllustration } from './promise/PromiseDecor';
import { PromisePlatforms } from './promise/PromisePlatforms';
import { PromiseTimeline } from './promise/PromiseTimeline';
import { PROMISE_COPY, PROMISE_STATS } from './promise/promise-data';

/**
 * The Khilona Junction Promise — final trust storytelling before testimonials / newsletter.
 * Static content; no CMS fetch. Kept as WhyKhilona for HomeSectionRenderer key stability.
 */
export function WhyKhilona() {
  return (
    <section
      aria-labelledby="khilona-promise-heading"
      className="relative overflow-hidden border-y border-black/[0.04]"
      style={{
        background: 'linear-gradient(180deg, #FFFBE8 0%, #FFF8DC 42%, #FFFBE8 100%)',
        color: '#0B1220',
      }}
    >
      {/* Soft golden radial */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 65% 40% at 50% 18%, rgba(255,212,0,0.14), transparent 70%)',
        }}
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -right-20 top-1/3 h-64 w-64 rounded-full bg-spark-500/20 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -left-16 bottom-1/4 h-56 w-56 rounded-full bg-spark-600/15 blur-3xl"
        aria-hidden
      />

      <PromiseDecor />

      <div className="relative z-[1] container mx-auto px-4 py-16 md:py-24">
        <PremiumTrackDivider className="mb-10 opacity-20 md:mb-12" />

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
            className="mt-3 font-display text-3xl font-bold tracking-tight text-foreground md:text-4xl lg:text-[2.75rem]"
          >
            {PROMISE_COPY.heading}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground md:text-lg">
            {PROMISE_COPY.subtitle}
          </p>
        </header>

        <PromiseIllustration className="mx-auto mt-10 max-w-xl md:mt-12" />

        {/* Trust stats — typography-led, rule-separated */}
        <dl className="mx-auto mt-12 grid max-w-3xl grid-cols-2 sm:grid-cols-4">
          {PROMISE_STATS.map((stat, i) => (
            <div
              key={stat.label}
              className={cn(
                'flex flex-col items-center px-3 py-5 text-center sm:px-5',
                i > 0 && 'sm:border-l sm:border-black/[0.08]',
                i % 2 === 1 && 'border-l border-black/[0.08]',
                i >= 2 && 'border-t border-black/[0.08] sm:border-t-0',
              )}
            >
              <dt className="order-2 mt-1 text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">
                {stat.label}
              </dt>
              <dd className="order-1 font-display text-2xl font-bold tracking-tight text-foreground md:text-3xl">
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>

        <PromisePlatforms />

        <PromiseTimeline />

        {/* Final CTA */}
        <div className="mt-14 flex flex-col items-center text-center md:mt-16">
          <p className="font-display text-xl font-bold tracking-tight text-foreground md:text-2xl">
            {PROMISE_COPY.ctaHeading}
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

        <PremiumTrackDivider className="mt-12 opacity-20 md:mt-14" />
      </div>
    </section>
  );
}
