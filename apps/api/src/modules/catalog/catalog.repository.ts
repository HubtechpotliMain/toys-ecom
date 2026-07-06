import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, ilike, isNull, lte, sql } from 'drizzle-orm';
import { brands, categories, createDatabase, productImages, productVariants, products, subcategories } from '@repo/db';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class CatalogRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  listCategories() { return this.db.select().from(categories).where(and(isNull(categories.deletedAt), eq(categories.isActive, true))).orderBy(asc(categories.sortOrder)); }
  findCategory(id: string) { return this.db.select().from(categories).where(and(eq(categories.id, id), isNull(categories.deletedAt))).limit(1); }
  findCategoryBySlug(slug: string) { return this.db.select().from(categories).where(and(eq(categories.slug, slug), isNull(categories.deletedAt))).limit(1); }
  createCategory(d: typeof categories.$inferInsert) { return this.db.insert(categories).values(d).returning(); }
  updateCategory(id: string, d: Partial<typeof categories.$inferInsert>) { return this.db.update(categories).set({ ...d, updatedAt: new Date() }).where(eq(categories.id, id)).returning(); }
  softDeleteCategory(id: string) { return this.db.update(categories).set({ deletedAt: new Date() }).where(eq(categories.id, id)); }

  listBrands() { return this.db.select().from(brands).where(and(isNull(brands.deletedAt), eq(brands.isActive, true))); }
  findBrand(id: string) { return this.db.select().from(brands).where(and(eq(brands.id, id), isNull(brands.deletedAt))).limit(1); }
  createBrand(d: typeof brands.$inferInsert) { return this.db.insert(brands).values(d).returning(); }
  updateBrand(id: string, d: Partial<typeof brands.$inferInsert>) { return this.db.update(brands).set({ ...d, updatedAt: new Date() }).where(eq(brands.id, id)).returning(); }
  softDeleteBrand(id: string) { return this.db.update(brands).set({ deletedAt: new Date() }).where(eq(brands.id, id)); }

  listProducts(filters: { categoryId?: string; brandId?: string; minPrice?: number; maxPrice?: number; q?: string; sort?: string; limit: number; offset: number }) {
    const conds = [isNull(products.deletedAt), eq(products.isActive, true)];
    if (filters.categoryId) conds.push(eq(products.categoryId, filters.categoryId));
    if (filters.brandId) conds.push(eq(products.brandId, filters.brandId));
    if (filters.minPrice !== undefined) conds.push(gte(products.basePrice, String(filters.minPrice)));
    if (filters.maxPrice !== undefined) conds.push(lte(products.basePrice, String(filters.maxPrice)));
    if (filters.q) conds.push(ilike(products.name, `%${filters.q}%`));
    const order = filters.sort === 'price_asc' ? asc(products.basePrice) : filters.sort === 'price_desc' ? desc(products.basePrice) : desc(products.createdAt);
    return this.db.select().from(products).where(and(...conds)).orderBy(order).limit(filters.limit).offset(filters.offset);
  }

  countProducts(filters: { categoryId?: string; brandId?: string; q?: string }) {
    const conds = [isNull(products.deletedAt), eq(products.isActive, true)];
    if (filters.categoryId) conds.push(eq(products.categoryId, filters.categoryId));
    if (filters.brandId) conds.push(eq(products.brandId, filters.brandId));
    if (filters.q) conds.push(ilike(products.name, `%${filters.q}%`));
    return this.db.select({ count: sql<number>`count(*)` }).from(products).where(and(...conds));
  }

  findProduct(id: string) { return this.db.select().from(products).where(and(eq(products.id, id), isNull(products.deletedAt))).limit(1); }
  findProductBySlug(slug: string) { return this.db.select().from(products).where(and(eq(products.slug, slug), isNull(products.deletedAt))).limit(1); }
  createProduct(d: typeof products.$inferInsert) { return this.db.insert(products).values(d).returning(); }
  updateProduct(id: string, d: Partial<typeof products.$inferInsert>) { return this.db.update(products).set({ ...d, updatedAt: new Date() }).where(eq(products.id, id)).returning(); }
  softDeleteProduct(id: string) { return this.db.update(products).set({ deletedAt: new Date() }).where(eq(products.id, id)); }

  getVariants(productId: string) { return this.db.select().from(productVariants).where(and(eq(productVariants.productId, productId), isNull(productVariants.deletedAt))); }
  getImages(productId: string) { return this.db.select().from(productImages).where(eq(productImages.productId, productId)).orderBy(asc(productImages.sortOrder)); }
  createVariant(d: typeof productVariants.$inferInsert) { return this.db.insert(productVariants).values(d).returning(); }
  createImage(d: typeof productImages.$inferInsert) { return this.db.insert(productImages).values(d).returning(); }
  incrementViewCount(id: string) { return this.db.update(products).set({ viewCount: sql`${products.viewCount} + 1` }).where(eq(products.id, id)); }
}
