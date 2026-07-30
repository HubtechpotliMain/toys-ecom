import type { Metadata } from 'next';
import Link from 'next/link';
import {
  buildContentMetadata,
  ContentPageShell,
  SectionHeading,
  FeatureCard,
  InfoRow,
  PrimaryLink,
} from '@/components/content/page-kit';
import { HELP_RELATED } from '@/components/content/page-kit/related';

export const metadata: Metadata = buildContentMetadata({
  title: 'Customer Support',
  description:
    'Khilona Junction customer support — chat, email, and phone help for orders, returns, payments, and product guidance.',
  path: '/support',
});

export default function SupportPage() {
  return (
    <ContentPageShell
      eyebrow="Help Center"
      title="Customer support"
      description="Real humans, toy-smart answers. Our care team helps families every day across India."
      breadcrumbLabel="Customer Support"
      accent="help"
      related={HELP_RELATED.filter((l) => l.href !== '/support')}
    >
      <div className="grid gap-4 md:grid-cols-3">
        <FeatureCard
          title="Order help"
          description="Tracking delays, address changes, missing items — we resolve quickly."
        />
        <FeatureCard
          title="Product guidance"
          description="Age suitability, safety standards, and gift recommendations from our team."
        />
        <FeatureCard
          title="Returns desk"
          description="Pickup scheduling, exchange status, and refund follow-ups in one place."
        />
      </div>

      <div className="mt-12 rounded-3xl border border-border/70 bg-white p-6 shadow-soft md:p-8">
        <SectionHeading title="Reach us" />
        <dl>
          <InfoRow label="Email" value={<a href="mailto:care@khilonaJunction.in" className="underline-offset-4 hover:underline">care@khilonaJunction.in</a>} />
          <InfoRow label="Phone" value="+91 1800-123-5466 (Mon–Sat, 10:00–19:00 IST)" />
          <InfoRow label="Average reply" value="Under 4 business hours on email" />
          <InfoRow
            label="Account help"
            value={
              <Link href="/account/support" className="font-medium text-foreground underline-offset-4 hover:underline">
                Open support tickets
              </Link>
            }
          />
        </dl>
        <div className="mt-6 flex flex-wrap gap-3">
          <PrimaryLink href="/contact">Send a message</PrimaryLink>
          <Link
            href="/faq"
            className="inline-flex items-center justify-center rounded-full border border-[#0B1220] px-6 py-3 text-sm font-semibold text-[#0B1220]"
          >
            Browse FAQs
          </Link>
        </div>
      </div>
    </ContentPageShell>
  );
}
