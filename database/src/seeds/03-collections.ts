import { collections, collectionProducts, products } from '../schema';
import type { SeedContext } from './types';

const COLLECTIONS = [
  { name: 'Best Sellers', slug: 'best-sellers' },
  { name: 'New Arrivals', slug: 'new-arrivals' },
  { name: 'Under ₹999', slug: 'under-999' },
  { name: 'Gift Ideas', slug: 'gift-ideas' },
  { name: 'Outdoor Fun', slug: 'outdoor-fun' },
];

export async function seedCollections({ db }: SeedContext) {
  const allProducts = await db.select({ id: products.id }).from(products).limit(20);

  for (let i = 0; i < COLLECTIONS.length; i++) {
    const col = COLLECTIONS[i]!;
    const [collection] = await db
      .insert(collections)
      .values({
        name: col.name,
        slug: col.slug,
        description: `${col.name} curated collection`,
        isActive: true,
        sortOrder: i + 1,
      })
      .onConflictDoNothing()
      .returning();

    if (!collection) continue;

    for (let j = 0; j < Math.min(5, allProducts.length); j++) {
      const product = allProducts[j];
      if (!product) continue;
      await db
        .insert(collectionProducts)
        .values({
          collectionId: collection.id,
          productId: product.id,
          sortOrder: j,
        })
        .onConflictDoNothing();
    }
  }
}
