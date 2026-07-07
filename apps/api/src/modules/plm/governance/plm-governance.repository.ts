import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, isNull, lte, sql } from 'drizzle-orm';
import {
  adminNotifications,
  adminPermissions,
  adminRolePermissions,
  adminUsers,
  auditLogs,
  bulkOperationItems,
  bulkOperations,
  createDatabase,
  entityChanges,
  productImages,
  productPublishSchedules,
  productSpecifications,
  productTags,
  productVariants,
  products,
  productVersions,
  productWorkflowEvents,
  tags,
} from '@repo/database';
import { DRIZZLE } from '../../../common/constants';

@Injectable()
export class PlmGovernanceRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  findProduct(productId: string) {
    return this.db.select().from(products).where(and(eq(products.id, productId), isNull(products.deletedAt))).limit(1);
  }

  findProductBySlug(slug: string, excludeId?: string) {
    const conds = [eq(products.slug, slug), isNull(products.deletedAt)];
    if (excludeId) conds.push(sql`${products.id} <> ${excludeId}`);
    return this.db.select({ id: products.id }).from(products).where(and(...conds)).limit(1);
  }

  updateProduct(productId: string, patch: Partial<typeof products.$inferInsert>) {
    return this.db.update(products).set({ ...patch, updatedAt: new Date() }).where(eq(products.id, productId)).returning();
  }

  softDeleteProduct(productId: string) {
    return this.db
      .update(products)
      .set({ deletedAt: new Date(), isActive: false, updatedAt: new Date() })
      .where(eq(products.id, productId))
      .returning();
  }

  createWorkflowEvent(input: typeof productWorkflowEvents.$inferInsert) {
    return this.db.insert(productWorkflowEvents).values(input).returning();
  }

  listWorkflowEvents(productId: string, limit = 50) {
    return this.db
      .select()
      .from(productWorkflowEvents)
      .where(eq(productWorkflowEvents.productId, productId))
      .orderBy(desc(productWorkflowEvents.createdAt))
      .limit(limit);
  }

  listApprovalQueue(limit: number, offset: number) {
    return this.db
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        status: products.status,
        updatedAt: products.updatedAt,
        createdBy: products.createdBy,
      })
      .from(products)
      .where(and(eq(products.status, 'pending_approval'), isNull(products.deletedAt)))
      .orderBy(desc(products.updatedAt))
      .limit(limit)
      .offset(offset);
  }

  countApprovalQueue() {
    return this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(products)
      .where(and(eq(products.status, 'pending_approval'), isNull(products.deletedAt)));
  }

  getNextVersionNumber(productId: string) {
    return this.db
      .select({ max: sql<number>`coalesce(max(${productVersions.versionNumber}), 0)::int` })
      .from(productVersions)
      .where(eq(productVersions.productId, productId));
  }

  createVersion(input: typeof productVersions.$inferInsert) {
    return this.db.insert(productVersions).values(input).returning();
  }

  listVersions(productId: string, limit: number, offset: number) {
    return this.db
      .select()
      .from(productVersions)
      .where(eq(productVersions.productId, productId))
      .orderBy(desc(productVersions.versionNumber))
      .limit(limit)
      .offset(offset);
  }

  getVersion(productId: string, versionId: string) {
    return this.db
      .select()
      .from(productVersions)
      .where(and(eq(productVersions.productId, productId), eq(productVersions.id, versionId)))
      .limit(1);
  }

  createEntityChange(input: typeof entityChanges.$inferInsert) {
    return this.db.insert(entityChanges).values(input).returning();
  }

  listEntityChanges(productId: string, limit: number, offset: number) {
    return this.db
      .select()
      .from(entityChanges)
      .where(and(eq(entityChanges.entityType, 'product'), eq(entityChanges.entityId, productId)))
      .orderBy(desc(entityChanges.createdAt))
      .limit(limit)
      .offset(offset);
  }

  createPublishSchedule(input: typeof productPublishSchedules.$inferInsert) {
    return this.db.insert(productPublishSchedules).values(input).returning();
  }

  listPublishSchedules(status?: string, limit = 50) {
    const conds = [];
    if (status) conds.push(eq(productPublishSchedules.status, status));
    return this.db
      .select({
        schedule: productPublishSchedules,
        productName: products.name,
        productSlug: products.slug,
      })
      .from(productPublishSchedules)
      .innerJoin(products, eq(productPublishSchedules.productId, products.id))
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(desc(productPublishSchedules.scheduledAt))
      .limit(limit);
  }

  listDueSchedules(at: Date) {
    return this.db
      .select()
      .from(productPublishSchedules)
      .where(and(eq(productPublishSchedules.status, 'pending'), lte(productPublishSchedules.scheduledAt, at)))
      .orderBy(productPublishSchedules.scheduledAt)
      .limit(100);
  }

  updatePublishSchedule(id: string, patch: Partial<typeof productPublishSchedules.$inferInsert>) {
    return this.db.update(productPublishSchedules).set({ ...patch, updatedAt: new Date() }).where(eq(productPublishSchedules.id, id)).returning();
  }

  createBulkOperation(input: typeof bulkOperations.$inferInsert) {
    return this.db.insert(bulkOperations).values(input).returning();
  }

  updateBulkOperation(id: string, patch: Partial<typeof bulkOperations.$inferInsert>) {
    return this.db.update(bulkOperations).set({ ...patch, updatedAt: new Date() }).where(eq(bulkOperations.id, id)).returning();
  }

  getBulkOperation(id: string) {
    return this.db.select().from(bulkOperations).where(eq(bulkOperations.id, id)).limit(1);
  }

  createBulkItems(items: Array<typeof bulkOperationItems.$inferInsert>) {
    if (!items.length) return Promise.resolve([]);
    return this.db.insert(bulkOperationItems).values(items).returning();
  }

  listBulkItems(bulkOperationId: string) {
    return this.db.select().from(bulkOperationItems).where(eq(bulkOperationItems.bulkOperationId, bulkOperationId));
  }

  updateBulkItem(id: string, patch: Partial<typeof bulkOperationItems.$inferInsert>) {
    return this.db.update(bulkOperationItems).set(patch).where(eq(bulkOperationItems.id, id)).returning();
  }

  createAdminNotification(input: typeof adminNotifications.$inferInsert) {
    return this.db.insert(adminNotifications).values(input).returning();
  }

  listAdminNotifications(adminUserId: string, limit = 50) {
    return this.db
      .select()
      .from(adminNotifications)
      .where(eq(adminNotifications.adminUserId, adminUserId))
      .orderBy(desc(adminNotifications.createdAt))
      .limit(limit);
  }

  listAdminsWithPermission(permissionName: string) {
    return this.db
      .select({ id: adminUsers.id, email: adminUsers.email })
      .from(adminUsers)
      .innerJoin(adminRolePermissions, eq(adminRolePermissions.roleId, adminUsers.roleId))
      .innerJoin(adminPermissions, eq(adminRolePermissions.permissionId, adminPermissions.id))
      .where(and(eq(adminPermissions.name, permissionName), eq(adminUsers.isActive, true)));
  }

  async buildProductSnapshot(productId: string) {
    const [product] = await this.findProduct(productId);
    if (!product) return null;
    const variants = await this.db
      .select()
      .from(productVariants)
      .where(and(eq(productVariants.productId, productId), isNull(productVariants.deletedAt)));
    const images = await this.db.select().from(productImages).where(eq(productImages.productId, productId));
    const specs = await this.db.select().from(productSpecifications).where(eq(productSpecifications.productId, productId));
    const tagRows = await this.db
      .select({ name: tags.name, slug: tags.slug })
      .from(productTags)
      .innerJoin(tags, eq(productTags.tagId, tags.id))
      .where(eq(productTags.productId, productId));
    return { product, variants, images, specs, tags: tagRows };
  }

  qualitySignals(productId: string) {
    return this.db.execute(sql`
      SELECT
        (SELECT COUNT(*)::int FROM product_images WHERE product_id = ${productId}) AS image_count,
        (SELECT COUNT(*)::int FROM product_images WHERE product_id = ${productId} AND coalesce(alt, '') <> '') AS alt_count,
        (SELECT COUNT(*)::int FROM product_variants WHERE product_id = ${productId} AND deleted_at IS NULL) AS variant_count,
        (SELECT COUNT(*)::int FROM inventory i JOIN product_variants v ON v.id = i.variant_id WHERE v.product_id = ${productId}) AS inventory_rows,
        (SELECT COUNT(*)::int FROM product_specifications WHERE product_id = ${productId}) AS spec_count,
        (SELECT COUNT(*)::int FROM product_documents WHERE product_id = ${productId} AND deleted_at IS NULL) AS doc_count,
        (SELECT COUNT(*)::int FROM product_tags WHERE product_id = ${productId}) AS tag_count,
        (SELECT COUNT(*)::int FROM ai_generated_content WHERE entity_type = 'product' AND entity_id = ${productId} AND status = 'approved') AS ai_approved
    `) as unknown as Promise<Array<{
      image_count: number;
      alt_count: number;
      variant_count: number;
      inventory_rows: number;
      spec_count: number;
      doc_count: number;
      tag_count: number;
      ai_approved: number;
    }>>;
  }

  listProductsForReadiness(limit = 500) {
    return this.db
      .select({ id: products.id, status: products.status })
      .from(products)
      .where(isNull(products.deletedAt))
      .limit(limit);
  }

  listAuditForProduct(productId: string, limit: number) {
    return this.db
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.entityType, 'product'), eq(auditLogs.entityId, productId)))
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit);
  }

  listProductIds(ids: string[]) {
    if (!ids.length) return Promise.resolve([]);
    return this.db.select({ id: products.id, status: products.status }).from(products).where(inArray(products.id, ids));
  }
}
