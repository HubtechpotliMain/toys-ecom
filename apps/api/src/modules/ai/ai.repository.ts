import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import {
  aiGeneratedContent,
  aiSeoHistory,
  brands,
  categories,
  createDatabase,
  productImages,
  productTags,
  products,
  tags,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class AiRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() {
    return this.drizzle.db;
  }

  createGeneratedContent(input: typeof aiGeneratedContent.$inferInsert) {
    return this.db.insert(aiGeneratedContent).values(input).returning();
  }

  listPending(limit = 50) {
    return this.db
      .select()
      .from(aiGeneratedContent)
      .where(eq(aiGeneratedContent.status, 'draft'))
      .orderBy(sql`${aiGeneratedContent.createdAt} desc`)
      .limit(limit);
  }

  approveGeneratedContent(id: string, adminUserId: string) {
    return this.db
      .update(aiGeneratedContent)
      .set({ status: 'approved', approvedBy: adminUserId, approvedAt: new Date(), updatedAt: new Date() })
      .where(eq(aiGeneratedContent.id, id))
      .returning();
  }

  rejectGeneratedContent(id: string) {
    return this.db
      .update(aiGeneratedContent)
      .set({ status: 'rejected', updatedAt: new Date() })
      .where(eq(aiGeneratedContent.id, id))
      .returning();
  }

  createSeoHistory(input: typeof aiSeoHistory.$inferInsert) {
    return this.db.insert(aiSeoHistory).values(input).returning();
  }

  updateProductSeo(productId: string, patch: { metaTitle?: string | null; metaDescription?: string | null }) {
    return this.db
      .update(products)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(products.id, productId), isNull(products.deletedAt)))
      .returning();
  }

  updateProductContent(
    productId: string,
    patch: { name?: string; shortDescription?: string | null; description?: string | null },
  ) {
    return this.db
      .update(products)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(products.id, productId), isNull(products.deletedAt)))
      .returning();
  }

  updateProductImageAlt(imageId: string, alt: string) {
    return this.db
      .update(productImages)
      .set({ alt, updatedAt: new Date() })
      .where(eq(productImages.id, imageId))
      .returning();
  }

  listProductImages(productId: string) {
    return this.db
      .select()
      .from(productImages)
      .where(eq(productImages.productId, productId))
      .orderBy(asc(productImages.sortOrder));
  }

  async replaceProductTags(productId: string, csv: string) {
    const raw = csv
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const unique = Array.from(new Set(raw)).slice(0, 20);

    return this.db.transaction(async (tx) => {
      const existing = unique.length
        ? await tx.select().from(tags).where(inArray(tags.slug, unique))
        : [];
      const bySlug = new Map(existing.map((t) => [t.slug, t]));

      const toInsert = unique
        .filter((s) => !bySlug.has(s))
        .map((s) => ({ name: s.replace(/-/g, ' '), slug: s }));
      if (toInsert.length) {
        const inserted = await tx.insert(tags).values(toInsert as never).returning();
        for (const t of inserted) bySlug.set(t.slug, t);
      }

      await tx.delete(productTags).where(eq(productTags.productId, productId));
      const rows = unique
        .map((s) => bySlug.get(s))
        .filter(Boolean)
        .map((t) => ({ productId, tagId: t!.id }));
      if (rows.length) await tx.insert(productTags).values(rows as never);

      return { tags: unique };
    });
  }

  /** Full product context for unique SEO / content generation. */
  findProducts(ids: string[]) {
    if (!ids.length) return Promise.resolve([]);
    return this.db
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        shortDescription: products.shortDescription,
        description: products.description,
        basePrice: products.basePrice,
        compareAtPrice: products.compareAtPrice,
        ageMin: products.ageMin,
        ageMax: products.ageMax,
        brandId: products.brandId,
        categoryId: products.categoryId,
        brandName: brands.name,
        categoryName: categories.name,
        metaTitle: products.metaTitle,
        metaDescription: products.metaDescription,
      })
      .from(products)
      .leftJoin(brands, eq(products.brandId, brands.id))
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .where(and(inArray(products.id, ids), isNull(products.deletedAt)));
  }
}
