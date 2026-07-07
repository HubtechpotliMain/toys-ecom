import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import {
  createDatabase,
  productRelations,
  productRelationshipRules,
  products,
} from '@repo/database';
import { DRIZZLE } from '../../../common/constants';

@Injectable()
export class ProductRelationshipRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  listRelations(productId: string, type?: string) {
    const conds = [eq(productRelations.productId, productId)];
    if (type) conds.push(eq(productRelations.type, type));
    return this.db
      .select({
        id: productRelations.id,
        productId: productRelations.productId,
        relatedProductId: productRelations.relatedProductId,
        type: productRelations.type,
        source: productRelations.source,
        priority: productRelations.priority,
        sortOrder: productRelations.sortOrder,
        isActive: productRelations.isActive,
        notes: productRelations.notes,
        relatedName: products.name,
        relatedSlug: products.slug,
      })
      .from(productRelations)
      .innerJoin(products, eq(products.id, productRelations.relatedProductId))
      .where(and(...conds))
      .orderBy(desc(productRelations.priority), productRelations.sortOrder);
  }

  listRelationsById(id: string) {
    return this.db.select().from(productRelations).where(eq(productRelations.id, id)).limit(1);
  }

  createRelation(data: typeof productRelations.$inferInsert) {
    return this.db.insert(productRelations).values(data).returning();
  }

  updateRelation(id: string, data: Partial<typeof productRelations.$inferInsert>) {
    return this.db.update(productRelations).set(data).where(eq(productRelations.id, id)).returning();
  }

  deleteRelation(id: string) {
    return this.db.delete(productRelations).where(eq(productRelations.id, id));
  }

  deleteAutoRelations(productId: string, type?: string) {
    const conds = [eq(productRelations.productId, productId), eq(productRelations.source, 'auto')];
    if (type) conds.push(eq(productRelations.type, type));
    return this.db.delete(productRelations).where(and(...conds));
  }

  listRules() {
    return this.db.select().from(productRelationshipRules).orderBy(desc(productRelationshipRules.priority));
  }

  upsertRule(data: typeof productRelationshipRules.$inferInsert & { id?: string }) {
    if (data.id) {
      return this.db.update(productRelationshipRules).set(data).where(eq(productRelationshipRules.id, data.id)).returning();
    }
    return this.db.insert(productRelationshipRules).values(data).returning();
  }

  deleteRule(id: string) {
    return this.db.delete(productRelationshipRules).where(eq(productRelationshipRules.id, id));
  }

  listActiveProducts(limit = 500, offset = 0) {
    return this.db.select({ id: products.id }).from(products).where(eq(products.isActive, true)).limit(limit).offset(offset);
  }
}
