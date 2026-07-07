import type { Metadata } from 'next';
import Link from 'next/link';
import { ShopContainer } from '@/components/layout/ShopContainer';
import { SectionHeader } from '@repo/ui/patterns/section-header';

export const metadata: Metadata = {
  title: 'Gift Finder',
  description: 'Find the perfect gift with our AI-powered toy finder — coming soon.',
};

export default function GiftFinderPage() {
  return (
    <ShopContainer>
      <div className="py-16 text-center">
        <p className="text-4xl">🎁</p>
        <h1 className="mt-4 text-display-sm font-bold">Gift Finder</h1>
        <p className="mx-auto mt-3 max-w-md text-muted-foreground">
          Tell us about the child and occasion — we&apos;ll recommend perfect toys. Full AI experience launching soon.
        </p>
        <Link
          href="/explore"
          className="mt-8 inline-block rounded-friendly bg-joy-700 px-6 py-3 font-medium text-white hover:bg-joy-800"
        >
          Browse Explore
        </Link>
      </div>
    </ShopContainer>
  );
}
