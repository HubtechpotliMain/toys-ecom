import { and, eq, gte, lte } from 'drizzle-orm';
import {
  discoveryDimensions,
  discoveryDimensionProducts,
  products,
} from '../schema';
import type { SeedContext } from './types';

type DimSeed = {
  type: string;
  slug: string;
  name: string;
  sortOrder: number;
  metadata: Record<string, unknown>;
  heroTitle?: string;
  buyingGuide?: string;
};

/**
 * 'age' dimensions carry two parallel unit systems in metadata:
 * - ageMin/ageMax: always in MONTHS, used to match against products.ageMin/ageMax for curation below.
 * - minAge/maxAge/unit: the human-facing display range read by content-sections.service.ts
 *   for the storefront "Shop by Age" cards — keep these in sync with `name`.
 */
const DIMENSIONS: DimSeed[] = [
  { type: 'age', slug: '0-12-months', name: '0–12 Months', sortOrder: 1, metadata: { emoji: '🍼', ageMin: 0, ageMax: 12, minAge: 0, maxAge: 12, unit: 'months' } },
  { type: 'age', slug: '1-3-years', name: '1–3 Years', sortOrder: 2, metadata: { emoji: '🧸', ageMin: 12, ageMax: 36, minAge: 1, maxAge: 3, unit: 'years' } },
  { type: 'age', slug: '3-5-years', name: '3–5 Years', sortOrder: 3, metadata: { emoji: '🎨', ageMin: 36, ageMax: 60, minAge: 3, maxAge: 5, unit: 'years' } },
  { type: 'age', slug: '5-8-years', name: '5–8 Years', sortOrder: 4, metadata: { emoji: '🚀', ageMin: 60, ageMax: 96, minAge: 5, maxAge: 8, unit: 'years' } },
  { type: 'age', slug: '8-12-years', name: '8–12 Years', sortOrder: 5, metadata: { emoji: '🎯', ageMin: 96, ageMax: 144, minAge: 8, maxAge: 12, unit: 'years' } },
  { type: 'age', slug: '13-18-years', name: 'Teenagers', sortOrder: 6, metadata: { emoji: '🎮', ageMin: 156, ageMax: 216, minAge: 13, maxAge: 18, unit: 'years' } },
  { type: 'age', slug: 'adults', name: 'Adults & Collectibles', sortOrder: 7, metadata: { emoji: '✨', ageMin: 216, ageMax: 999, minAge: 18, maxAge: null, unit: 'years' } },
  { type: 'interest', slug: 'building-blocks', name: 'Building Blocks', sortOrder: 1, metadata: { emoji: '🧱' } },
  { type: 'interest', slug: 'stem', name: 'STEM & Science', sortOrder: 2, metadata: { emoji: '🔬' }, heroTitle: 'STEM Toys for Curious Minds', buyingGuide: 'STEM toys build problem-solving, logic, and creativity. Look for age-appropriate kits with clear instructions and safe materials.' },
  { type: 'interest', slug: 'creative', name: 'Creative & Arts', sortOrder: 3, metadata: { emoji: '🎨' } },
  { type: 'interest', slug: 'outdoor', name: 'Outdoor Play', sortOrder: 4, metadata: { emoji: '⚽' } },
  { type: 'interest', slug: 'gaming', name: 'Games & Puzzles', sortOrder: 5, metadata: { emoji: '🎲' } },
  { type: 'occasion', slug: 'birthday-gifts', name: 'Birthday Gifts', sortOrder: 1, metadata: { emoji: '🎂' } },
  { type: 'occasion', slug: 'return-gifts', name: 'Return Gifts', sortOrder: 2, metadata: { emoji: '🎁' } },
  { type: 'budget', slug: 'under-299', name: 'Under ₹299', sortOrder: 1, metadata: { priceMax: 299 } },
  { type: 'budget', slug: '300-499', name: '₹300 – ₹499', sortOrder: 2, metadata: { priceMin: 300, priceMax: 499 } },
  { type: 'budget', slug: '500-999', name: '₹500 – ₹999', sortOrder: 3, metadata: { priceMin: 500, priceMax: 999 } },
  { type: 'trending', slug: 'trending-today', name: 'Trending Today', sortOrder: 1, metadata: { collectionSlug: 'best-sellers' } },
  { type: 'trending', slug: 'editors-picks', name: "Editor's Picks", sortOrder: 2, metadata: { collectionSlug: 'gift-ideas' } },
];

export async function seedDiscovery({ db }: SeedContext) {
  const allProducts = await db.select({ id: products.id, ageMin: products.ageMin, ageMax: products.ageMax, basePrice: products.basePrice }).from(products).limit(30);

  for (const dim of DIMENSIONS) {
    const canonicalPath = `/explore/${dim.type}/${dim.slug}`;
    const [row] = await db
      .insert(discoveryDimensions)
      .values({
        type: dim.type,
        slug: dim.slug,
        name: dim.name,
        sortOrder: dim.sortOrder,
        isActive: true,
        metadata: dim.metadata,
        heroTitle: dim.heroTitle ?? dim.name,
        heroSubtitle: `Discover the best ${dim.name.toLowerCase()} at Khilona Junction`,
        buyingGuide: dim.buyingGuide ?? null,
        faq: [
          { question: `What makes ${dim.name} special?`, answer: `We curate ${dim.name.toLowerCase()} toys for safety, quality, and developmental value.` },
        ],
        seoTitle: `${dim.name} | Khilona Junction`,
        seoDescription: `Shop ${dim.name.toLowerCase()} — premium toys with fast delivery across India.`,
        canonicalPath,
      })
      .onConflictDoNothing()
      .returning();

    const [existing] = row
      ? [row]
      : await db
          .select()
          .from(discoveryDimensions)
          .where(and(eq(discoveryDimensions.type, dim.type), eq(discoveryDimensions.slug, dim.slug)))
          .limit(1);

    if (!existing) continue;

    let productIds = allProducts.map((p) => p.id);
    if (dim.type === 'age' && typeof dim.metadata['ageMin'] === 'number' && typeof dim.metadata['ageMax'] === 'number') {
      const bandMin = dim.metadata['ageMin'] as number;
      const bandMax = dim.metadata['ageMax'] as number;
      productIds = allProducts
        .filter((p) => {
          const pMin = p.ageMin ?? 0;
          const pMax = p.ageMax ?? 999;
          return pMin <= bandMax && pMax >= bandMin;
        })
        .map((p) => p.id);
    }
    if (dim.type === 'budget') {
      const priceMin = (dim.metadata['priceMin'] as number) ?? 0;
      const priceMax = (dim.metadata['priceMax'] as number) ?? 999999;
      productIds = allProducts
        .filter((p) => {
          const price = parseFloat(p.basePrice);
          return price >= priceMin && price <= priceMax;
        })
        .map((p) => p.id);
    }

    for (let i = 0; i < Math.min(8, productIds.length); i++) {
      const productId = productIds[i];
      if (!productId) continue;
      await db
        .insert(discoveryDimensionProducts)
        .values({ dimensionId: existing.id, productId, sortOrder: i })
        .onConflictDoNothing();
    }
  }
}
