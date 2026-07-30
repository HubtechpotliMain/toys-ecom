import type { Metadata } from 'next';
import {
  buildContentMetadata,
  ContentPageShell,
  SectionHeading,
  FeatureCard,
} from '@/components/content/page-kit';
import { LEGAL_RELATED } from '@/components/content/page-kit/related';

export const metadata: Metadata = buildContentMetadata({
  title: 'Cookie Policy',
  description:
    'Khilona Junction cookie policy — how we use essential, analytics, and preference cookies, and how you can control them.',
  path: '/cookies',
});

export default function CookiesPage() {
  return (
    <ContentPageShell
      eyebrow="Legal"
      title="Cookie policy"
      description="We use cookies to keep your cart, remember preferences, and improve the shopping journey — always with clarity."
      breadcrumbLabel="Cookie Policy"
      accent="legal"
      related={LEGAL_RELATED.filter((l) => l.href !== '/cookies')}
    >
      <SectionHeading title="Types of cookies we use" />
      <div className="grid gap-4 md:grid-cols-3">
        <FeatureCard
          title="Essential"
          description="Required for login, cart, checkout security, and fraud prevention. These cannot be switched off."
        />
        <FeatureCard
          title="Preferences"
          description="Remember language, recently viewed toys, and UI choices for a smoother return visit."
        />
        <FeatureCard
          title="Analytics"
          description="Help us understand which collections delight families so we can improve discovery — without selling personal data."
        />
      </div>

      <div className="mt-12 space-y-4 text-sm leading-relaxed text-muted-foreground">
        <p>
          You can control non-essential cookies through your browser settings and our on-site consent
          banner where available. Blocking essential cookies may prevent checkout from working correctly.
        </p>
        <p>
          Third-party tools (payments, analytics) may set their own cookies under their policies. We
          select partners who meet our security and privacy standards.
        </p>
        <p>
          For personal data requests related to cookies and tracking, email{' '}
          <strong className="text-foreground">privacy@khilonaJunction.in</strong>.
        </p>
      </div>
    </ContentPageShell>
  );
}
