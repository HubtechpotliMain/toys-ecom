import { Shield, Truck, RotateCcw, Headphones, Award } from 'lucide-react';

const PILLARS = [
  { icon: Award, title: 'Premium Quality', desc: 'Curated toys from trusted brands only' },
  { icon: Shield, title: 'Safe & Authentic', desc: 'Certified products, no counterfeits' },
  { icon: Truck, title: 'Fast Shipping', desc: 'Dispatch within 24 hours on most orders' },
  { icon: RotateCcw, title: 'Easy Returns', desc: 'Hassle-free 7-day return policy' },
  { icon: Headphones, title: 'Parent Support', desc: 'Friendly help when you need it' },
];

/**
 * Editorial trust strip — not a five-up identical card grid (constitution anti-AI).
 */
export function WhyKhilona() {
  return (
    <section className="border-y border-black/[0.04] bg-surface-cream/40 py-16 md:py-24">
      <div className="container mx-auto grid gap-12 px-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16">
        <header className="max-w-md">
          <p className="text-sm font-medium tracking-wide text-muted-foreground">Why parents stay</p>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-foreground md:text-4xl">
            Why Khilona Junction
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            Premium toys, parent-first service — built like a station you trust every journey.
          </p>
        </header>

        <ul className="divide-y divide-black/[0.06]">
          {PILLARS.map(({ icon: Icon, title, desc }) => (
            <li key={title} className="flex gap-4 py-5 first:pt-0 last:pb-0">
              <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-snow text-foreground shadow-soft">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <div>
                <h3 className="font-semibold text-foreground">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{desc}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
