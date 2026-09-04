import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';
import {
  createDatabase,
  discoveryDimensionProducts,
  discoveryDimensions,
  products,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class DiscoveryRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  listByType(type?: string) {
    const conds = [eq(discoveryDimensions.isActive, true)];
    if (type) conds.push(eq(discoveryDimensions.type, type));
    return this.db
      .select()
      .from(discoveryDimensions)
      .where(and(...conds))
      .orderBy(asc(discoveryDimensions.sortOrder));
  }

  findByTypeAndSlug(type: string, slug: string) {
    return this.db
      .select()
      .from(discoveryDimensions)
      .where(and(eq(discoveryDimensions.type, type), eq(discoveryDimensions.slug, slug), eq(discoveryDimensions.isActive, true)))
      .limit(1);
  }

  findExploreCanonicalForCategory(categorySlug: string) {
    return this.db
      .select({ canonicalPath: discoveryDimensions.canonicalPath, type: discoveryDimensions.type, slug: discoveryDimensions.slug })
      .from(discoveryDimensions)
      .where(
        and(
          eq(discoveryDimensions.isActive, true),
          sql`(${discoveryDimensions.slug} = ${categorySlug} OR ${discoveryDimensions.metadata}->>'categorySlug' = ${categorySlug})`,
        ),
      )
      .limit(1);
  }

  listRelatedDimensions(type: string, excludeSlug: string, limit = 4) {
    return this.db
      .select()
      .from(discoveryDimensions)
      .where(
        and(
          eq(discoveryDimensions.type, type),
          eq(discoveryDimensions.isActive, true),
          sql`${discoveryDimensions.slug} != ${excludeSlug}`,
        ),
      )
      .orderBy(asc(discoveryDimensions.sortOrder))
      .limit(limit);
  }

  findById(id: string) {
    return this.db.select().from(discoveryDimensions).where(eq(discoveryDimensions.id, id)).limit(1);
  }

  listDimensionProductIds(dimensionId: string, limit: number, offset: number) {
    return this.db
      .select({ productId: discoveryDimensionProducts.productId })
      .from(discoveryDimensionProducts)
      .where(eq(discoveryDimensionProducts.dimensionId, dimensionId))
      .orderBy(asc(discoveryDimensionProducts.sortOrder))
      .limit(limit)
      .offset(offset);
  }

  countDimensionProducts(dimensionId: string) {
    return this.db
      .select({ count: sql<number>`count(*)` })
      .from(discoveryDimensionProducts)
      .where(eq(discoveryDimensionProducts.dimensionId, dimensionId));
  }

  listProductIdsByDimensionSlug(type: string, slug: string) {
    return this.db
      .select({ productId: discoveryDimensionProducts.productId })
      .from(discoveryDimensionProducts)
      .innerJoin(discoveryDimensions, eq(discoveryDimensions.id, discoveryDimensionProducts.dimensionId))
      .where(and(eq(discoveryDimensions.type, type), eq(discoveryDimensions.slug, slug)));
  }

  listDimensionSlugsForProduct(productId: string) {
    return this.db
      .select({ type: discoveryDimensions.type, slug: discoveryDimensions.slug })
      .from(discoveryDimensionProducts)
      .innerJoin(discoveryDimensions, eq(discoveryDimensions.id, discoveryDimensionProducts.dimensionId))
      .where(eq(discoveryDimensionProducts.productId, productId));
  }

  createDimension(data: typeof discoveryDimensions.$inferInsert) {
    return this.db.insert(discoveryDimensions).values(data).returning();
  }

  updateDimension(id: string, data: Partial<typeof discoveryDimensions.$inferInsert>) {
    return this.db.update(discoveryDimensions).set({ ...data, updatedAt: new Date() }).where(eq(discoveryDimensions.id, id)).returning();
  }

  setDimensionProducts(dimensionId: string, items: Array<{ productId: string; sortOrder: number }>) {
    return this.db.transaction(async (tx) => {
      await tx.delete(discoveryDimensionProducts).where(eq(discoveryDimensionProducts.dimensionId, dimensionId));
      if (items.length) {
        await tx.insert(discoveryDimensionProducts).values(
          items.map((item) => ({ dimensionId, productId: item.productId, sortOrder: item.sortOrder })),
        );
      }
    });
  }

  listDimensionIdsByProduct(productId: string) {
    return this.db
      .select({ dimensionId: discoveryDimensionProducts.dimensionId })
      .from(discoveryDimensionProducts)
      .where(eq(discoveryDimensionProducts.productId, productId));
  }

  addProductToDimension(dimensionId: string, productId: string, sortOrder = 0) {
    return this.db
      .insert(discoveryDimensionProducts)
      .values({ dimensionId, productId, sortOrder })
      .onConflictDoNothing()
      .returning();
  }

  removeProductFromDimension(dimensionId: string, productId: string) {
    return this.db
      .delete(discoveryDimensionProducts)
      .where(
        and(
          eq(discoveryDimensionProducts.dimensionId, dimensionId),
          eq(discoveryDimensionProducts.productId, productId),
        ),
      );
  }

  listProductsByAgeBand(ageMinMonths: number, ageMaxMonths: number, limit: number, offset: number) {
    return this.db
      .select()
      .from(products)
      .where(
        and(
          isNull(products.deletedAt),
          eq(products.isActive, true),
          // Products with no age data used to match EVERY band (null passed both
          // checks), so all seven age pages listed the entire catalogue. A product
          // now needs at least one age bound, and each stated bound must overlap.
          or(isNotNull(products.ageMin), isNotNull(products.ageMax)),
          or(isNull(products.ageMin), lte(products.ageMin, ageMaxMonths)),
          or(isNull(products.ageMax), gte(products.ageMax, ageMinMonths)),
        ),
      )
      .orderBy(desc(products.viewCount))
      .limit(limit)
      .offset(offset);
  }

  countProductsByAgeBand(ageMinMonths: number, ageMaxMonths: number) {
    return this.db
      .select({ count: sql<number>`count(*)` })
      .from(products)
      .where(
        and(
          isNull(products.deletedAt),
          eq(products.isActive, true),
          // Products with no age data used to match EVERY band (null passed both
          // checks), so all seven age pages listed the entire catalogue. A product
          // now needs at least one age bound, and each stated bound must overlap.
          or(isNotNull(products.ageMin), isNotNull(products.ageMax)),
          or(isNull(products.ageMin), lte(products.ageMin, ageMaxMonths)),
          or(isNull(products.ageMax), gte(products.ageMax, ageMinMonths)),
        ),
      );
  }
}
