import { and, asc, eq, isNull } from 'drizzle-orm';
import type { Database } from '../index';
import {
  brands,
  categories,
  productImages,
  products,
  productVariants,
} from '../schema';

export async function getProductBySlug(db: Database, slug: string) {
  const rows = await db
    .select({
      product: products,
      category: categories,
      brand: brands,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .leftJoin(brands, eq(products.brandId, brands.id))
    .where(and(eq(products.slug, slug), isNull(products.deletedAt)))
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  const variants = await db
    .select()
    .from(productVariants)
    .where(eq(productVariants.productId, row.product.id));

  const images = await db
    .select()
    .from(productImages)
    .where(eq(productImages.productId, row.product.id))
    .orderBy(asc(productImages.sortOrder));

  return {
    ...row.product,
    category: row.category,
    brand: row.brand,
    variants,
    images,
  };
}
