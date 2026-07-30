import type { Metadata } from 'next';
import {
  buildContentMetadata,
  ContentPageShell,
  SectionHeading,
  FeatureCard,
  PrimaryLink,
} from '@/components/content/page-kit';
import { HELP_RELATED } from '@/components/content/page-kit/related';

export const metadata: Metadata = buildContentMetadata({
  title: 'Gift Cards',
  description:
    'Send joy with Khilona Junction gift cards. Purchase digital gift cards, redeem at checkout, and celebrate every occasion.',
  path: '/gift-cards',
});

export default function GiftCardsPage() {
  return (
    <ContentPageShell
      eyebrow="Help Center"
      title="Gift cards"
      description="Give the gift of play. Digital Khilona Junction gift cards arrive instantly and never expire for 12 months from purchase."
      breadcrumbLabel="Gift Cards"
      accent="gift"
      related={HELP_RELATED}
    >
      <div className="overflow-hidden rounded-3xl border border-border/70 bg-gradient-to-br from-[#FFD400] via-[#FFE566] to-[#FFF7CC] p-8 shadow-soft md:p-12">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#0B1220]/70">
          Digital gift card
        </p>
        <h2 className="mt-3 font-display text-3xl font-bold text-[#0B1220] md:text-4xl">
          Khilona Junction Club Card
        </h2>
        <p className="mt-3 max-w-lg text-sm text-[#394150] md:text-base">
          Perfect for birthdays, festivals, and surprise deliveries. Redeemable on thousands of toys
          across India.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <PrimaryLink href="/contact">Purchase gift card</PrimaryLink>
          <a
            href="#redeem"
            className="inline-flex items-center justify-center rounded-full border border-[#0B1220] px-6 py-3 text-sm font-semibold text-[#0B1220]"
          >
            How to redeem
          </a>
        </div>
      </div>

      <div className="mt-12 grid gap-4 md:grid-cols-3">
        <FeatureCard
          title="Instant delivery"
          description="Cards are emailed within minutes with a unique secure code."
        />
        <FeatureCard
          title="Flexible amounts"
          description="Choose popular denominations or a custom amount that fits your celebration."
        />
        <FeatureCard
          title="Easy checkout"
          description="Apply the code at checkout — leftover balance stays on the card."
        />
      </div>

      <div id="redeem" className="mt-12 scroll-mt-24">
        <SectionHeading
          title="Redeem a gift card"
          description="At checkout, open Gift Card / Promo, paste your code, and apply. Need help? Our support team can guide you."
        />
        <PrimaryLink href="/support">Get redeem help</PrimaryLink>
      </div>

      <div className="mt-12">
        <SectionHeading title="Gift card FAQ" />
        <div className="space-y-3">
          {[
            {
              q: 'Do gift cards expire?',
              a: 'Standard digital cards are valid for 12 months from the date of purchase.',
            },
            {
              q: 'Can I use multiple cards?',
              a: 'Yes — you can stack eligible gift cards on a single order where the system allows.',
            },
            {
              q: 'Are gift cards refundable?',
              a: 'Unused gift cards may be cancelled within 24 hours of purchase if unused. Contact support.',
            },
          ].map((item) => (
            <details
              key={item.q}
              className="group rounded-2xl border border-border/70 bg-white p-5 shadow-soft open:shadow-md"
            >
              <summary className="cursor-pointer list-none font-semibold text-foreground">
                {item.q}
              </summary>
              <p className="mt-2 text-sm text-muted-foreground">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </ContentPageShell>
  );
}
