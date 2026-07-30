'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ContentPageShell,
  SectionHeading,
  StepList,
  PrimaryLink,
} from '@/components/content/page-kit';
import { HELP_RELATED } from '@/components/content/page-kit/related';

const TIMELINE = [
  { title: 'Order placed', description: 'We confirm payment and reserve inventory.' },
  { title: 'Packed at the station', description: 'Your toys are quality-checked and packed.' },
  { title: 'Out for delivery', description: 'Courier partner is on the way to your address.' },
  { title: 'Delivered', description: 'Journey complete — time to play.' },
];

export function TrackOrderClient() {
  const [orderId, setOrderId] = useState('');
  const [contact, setContact] = useState('');
  const [submitted, setSubmitted] = useState(false);

  return (
    <ContentPageShell
      eyebrow="Help Center"
      title="Track your order"
      description="Enter your order ID and phone or email to see where your toy adventure is right now."
      breadcrumbLabel="Track Order"
      accent="track"
      related={HELP_RELATED.filter((l) => l.href !== '/track-order')}
    >
      <div className="rounded-3xl border border-border/70 bg-white p-6 shadow-soft md:p-8">
        <SectionHeading
          title="Find your shipment"
          description="Use the details from your order confirmation email or SMS."
        />
        <form
          className="grid gap-4 md:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            setSubmitted(true);
          }}
        >
          <div className="space-y-2">
            <label htmlFor="orderId" className="text-sm font-semibold text-foreground">
              Order ID
            </label>
            <input
              id="orderId"
              required
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              placeholder="e.g. KJ-104829"
              className="h-12 w-full rounded-xl border border-input bg-background px-4 text-sm outline-none focus:ring-2 focus:ring-spark-400"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="contact" className="text-sm font-semibold text-foreground">
              Phone or email
            </label>
            <input
              id="contact"
              required
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="Registered phone / email"
              className="h-12 w-full rounded-xl border border-input bg-background px-4 text-sm outline-none focus:ring-2 focus:ring-spark-400"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              className="inline-flex h-12 items-center justify-center rounded-full bg-[#0B1220] px-8 text-sm font-semibold text-white transition hover:bg-[#161f2e]"
            >
              Track order
            </button>
          </div>
        </form>

        {submitted ? (
          <div className="mt-8 rounded-2xl border border-dashed border-border bg-[#FFF8DC]/70 p-5">
            <p className="text-sm font-medium text-foreground">
              For live tracking on order <strong>{orderId || 'your order'}</strong>, open your account
              orders page — status updates appear as soon as the courier scans the package.
            </p>
            <div className="mt-4">
              <PrimaryLink href="/account/orders">Go to My Orders</PrimaryLink>
            </div>
          </div>
        ) : null}
      </div>

      <div className="mt-12">
        <SectionHeading title="What the timeline looks like" />
        <StepList steps={TIMELINE} />
      </div>

      <p className="mt-8 text-sm text-muted-foreground">
        Need help with a delayed shipment?{' '}
        <Link href="/support" className="font-semibold text-foreground underline-offset-4 hover:underline">
          Contact customer support
        </Link>
        .
      </p>
    </ContentPageShell>
  );
}
