import { Shield, Truck, RotateCcw, Headphones, Award } from 'lucide-react';
import { SectionHeader } from '@repo/ui/patterns/section-header';

const PILLARS = [
  { icon: Award, title: 'Premium Quality', desc: 'Curated toys from trusted brands only' },
  { icon: Shield, title: 'Safe & Authentic', desc: 'Certified products, no counterfeits' },
  { icon: Truck, title: 'Fast Shipping', desc: 'Dispatch within 24 hours on most orders' },
  { icon: RotateCcw, title: 'Easy Returns', desc: 'Hassle-free 7-day return policy' },
  { icon: Headphones, title: 'Parent Support', desc: 'Friendly help when you need it' },
];

export function WhyKhilona() {
  return (
    <section className="container mx-auto px-4 py-16">
      <SectionHeader
        title="Why Khilona Junction"
        subtitle="Premium toys, parent-first service"
        align="center"
      />
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
        {PILLARS.map(({ icon: Icon, title, desc }) => (
          <div
            key={title}
            className="flex flex-col items-center rounded-friendly border border-border/60 bg-surface-snow p-6 text-center shadow-soft"
          >
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-joy-50 text-joy-700">
              <Icon className="h-6 w-6" />
            </div>
            <h3 className="font-semibold">{title}</h3>
            <p className="mt-2 text-body-sm text-muted-foreground">{desc}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
