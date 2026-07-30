import type { Metadata } from 'next';
import {
  buildContentMetadata,
  ContentPageShell,
  SectionHeading,
  FeatureCard,
  StepList,
  PrimaryLink,
} from '@/components/content/page-kit';
import { HELP_RELATED } from '@/components/content/page-kit/related';

export const metadata: Metadata = buildContentMetadata({
  title: 'Cancellation Policy',
  description:
    'Cancel Khilona Junction orders before they ship. Learn timelines, refund rules, and how to request a cancellation.',
  path: '/cancellation',
});

export default function CancellationPage() {
  return (
    <ContentPageShell
      eyebrow="Help Center"
      title="Cancellation policy"
      description="Need to stop an order before it leaves the station? Here is exactly when and how cancellations work."
      breadcrumbLabel="Cancellation Policy"
      accent="help"
      related={HELP_RELATED}
    >
      <SectionHeading title="When you can cancel" />
      <div className="grid gap-4 md:grid-cols-2">
        <FeatureCard
          title="Before packing"
          description="Cancel instantly from My Orders while the status is still Placed or Confirmed."
        />
        <FeatureCard
          title="After dispatch"
          description="Once shipped, cancel is unavailable — request a return after delivery instead."
        />
      </div>

      <div className="mt-12">
        <SectionHeading title="How to cancel" />
        <StepList
          steps={[
            {
              title: 'Open My Orders',
              description: 'Sign in and select the order you want to cancel.',
            },
            {
              title: 'Choose Cancel',
              description: 'If the order has not been packed, the Cancel option will be available.',
            },
            {
              title: 'Confirm reason',
              description: 'Tell us why — it helps us improve assortment and packaging.',
            },
            {
              title: 'Refund processed',
              description: 'Prepaid orders are refunded to the original method after confirmation.',
            },
          ]}
        />
      </div>

      <div className="mt-10">
        <PrimaryLink href="/account/orders">Manage orders</PrimaryLink>
      </div>
    </ContentPageShell>
  );
}
