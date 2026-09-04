import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/seo-engine';
import Link from 'next/link';
import { CategoryCard } from '@/components/cards/CategoryCard';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { ShopContainer } from '@/components/layout/ShopContainer';
import { discoveryApi } from '@/lib/api';
import { AGE_BANDS } from '@/lib/navigation';

export const metadata: Metadata = buildMetadata(
  { pageType: 'page', title: 'Explore Toys by Age, Interest, Occasion & Budget', description: 'Find the right toy fast: browse Khilona Junction by age group, interest, occasion or budget, with fast delivery across India.', canonicalPath: '/explore' },
  { title: 'Explore Toys by Age, Interest, Occasion & Budget', description: 'Find the right toy fast: browse Khilona Junction by age group, interest, occasion or budget, with fast delivery across India.' },
);

export const revalidate = 60;

export default async function ExplorePage() {
  let nav: Awaited<ReturnType<typeof discoveryApi.getNav>>['data'] = null;
  try {
    const res = await discoveryApi.getNav();
    nav = res.data;
  } catch {
    nav = null;
  }

  const cardLink = (href: string, name: string, imageUrl?: string | null) => (
    <CategoryCard href={href} name={name} imageUrl={imageUrl} />
  );

  return (
    <ShopContainer>
      <div className="py-8">
        <h1 className="text-display-sm font-bold">Explore</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Find the perfect toy through curated experiences — by age, interest, occasion, or budget.
        </p>
      </div>

      <section id="age" className="mb-12">
        <SectionHeader title="Explore by Age" />
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {AGE_BANDS.map((age) => (
            <Link
              key={age.href}
              href={age.href}
              className="flex flex-col items-center rounded-friendly border bg-surface-snow p-6 text-center shadow-soft transition hover:shadow-lift"
            >
              <span className="text-3xl">{age.emoji}</span>
              <span className="mt-2 font-medium">{age.label}</span>
            </Link>
          ))}
        </div>
      </section>

      {nav?.interest && nav.interest.length > 0 && (
        <section id="interest" className="mb-12">
          <SectionHeader title="Explore by Interest" />
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {nav.interest.map((item) => (
              <div key={item.id}>
                {cardLink(
                  `/explore/interest/${item.slug}`,
                  `${item.emoji ?? '✨'} ${item.name}`,
                  item.imageUrl,
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {nav?.occasion && nav.occasion.length > 0 && (
        <section id="occasion" className="mb-12">
          <SectionHeader title="Explore by Occasion" />
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
            {nav.occasion.map((item) => (
              <div key={item.id}>
                {cardLink(`/explore/occasion/${item.slug}`, `${item.emoji ?? '🎁'} ${item.name}`)}
              </div>
            ))}
          </div>
        </section>
      )}

      {nav?.budget && nav.budget.length > 0 && (
        <section id="budget" className="mb-12">
          <SectionHeader title="Shop by Budget" />
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
            {nav.budget.map((item) => (
              <div key={item.id}>{cardLink(`/explore/budget/${item.slug}`, item.name)}</div>
            ))}
          </div>
        </section>
      )}

      <section className="mb-12 rounded-friendly border bg-surface-mist/30 p-6 text-center">
        <h2 className="text-lg font-semibold">Gift Finder</h2>
        <p className="mt-2 text-sm text-muted-foreground">AI-powered gift recommendations — coming soon.</p>
        <Link href="/explore/gift-finder" className="mt-4 inline-block text-trust-700 hover:underline">
          Learn more →
        </Link>
      </section>
    </ShopContainer>
  );
}
