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

  /**
   * Replace a product's memberships in one transaction and, when any age
   * dimension was added or removed, derive products.age_min/age_max from the
   * age bands it now belongs to (min of mins, max of maxes; NULL when it
   * belongs to none). Keeps the two representations the storefront and search
   * index read from in agreement with what the operator ticked.
   */
  setProductMembershipsAtomic(productId: string, dimensionIds: string[]) {
    return this.db.transaction(async (tx) => {
      const existing = await tx
        .select({ dimensionId: discoveryDimensionProducts.dimensionId })
        .from(discoveryDimensionProducts)
        .where(eq(discoveryDimensionProducts.productId, productId));
      const currentSet = new Set(existing.map((r) => r.dimensionId));
      const desiredSet = new Set(dimensionIds);
      const toAdd = [...desiredSet].filter((id) => !currentSet.has(id));
      const toRemove = [...currentSet].filter((id) => !desiredSet.has(id));

      if (toAdd.length) {
        await tx
          .insert(discoveryDimensionProducts)
          .values(toAdd.map((dimensionId) => ({ dimensionId, productId, sortOrder: 0 })))
          .onConflictDoNothing();
      }
      if (toRemove.length) {
        await tx
          .delete(discoveryDimensionProducts)
          .where(and(eq(discoveryDimensionProducts.productId, productId), inArray(discoveryDimensionProducts.dimensionId, toRemove)));
      }

      const touched = [...toAdd, ...toRemove];
      let age: { ageMin: number | null; ageMax: number | null } | null = null;
      if (touched.length) {
        const [touchedAge] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(discoveryDimensions)
          .where(and(inArray(discoveryDimensions.id, touched), eq(discoveryDimensions.type, 'age')));
        if ((touchedAge?.n ?? 0) > 0) {
          const [bounds] = await tx
            .select({
              ageMin: sql<number | null>`min((${discoveryDimensions.metadata}->>'ageMin')::int)`,
              ageMax: sql<number | null>`max((${discoveryDimensions.metadata}->>'ageMax')::int)`,
            })
            .from(discoveryDimensionProducts)
            .innerJoin(discoveryDimensions, eq(discoveryDimensions.id, discoveryDimensionProducts.dimensionId))
            .where(and(eq(discoveryDimensionProducts.productId, productId), eq(discoveryDimensions.type, 'age')));
          age = { ageMin: bounds?.ageMin ?? null, ageMax: bounds?.ageMax ?? null };
          await tx
            .update(products)
            .set({ ageMin: age.ageMin, ageMax: age.ageMax, updatedAt: new Date() })
            .where(eq(products.id, productId));
        }
      }

      return { added: toAdd.length, removed: toRemove.length, age };
    });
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
