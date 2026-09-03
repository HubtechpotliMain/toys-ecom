import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, or } from 'drizzle-orm';
import type { createDatabase } from '@repo/database';
import {
  attributeGroups,
  attributeSetAttributes,
  attributeSetBrands,
  attributeSets,
  attributes,
  attributeValues,
  brands,
  categories,
  categoryProductTypes,
  pimProductExtensions,
  productActivity,
  productAttributeValues,
  productCompliance,
  productContent,
  productFamilies,
  productGifting,
  productIntelligence,
  mediaAssets,
  productMedia,
  productSearchMeta,
  productSeo,
  productTemplates,
  productTypes,
  catalogRules,
  brandPimDefaults,
  productSpecifications,
  collectionProducts,
  productVariants,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

type Db = ReturnType<typeof createDatabase>['db'];

/** Never allow path-id override via body spread */
function stripKeys<T extends Record<string, unknown>>(data: T, keys: string[]): Partial<T> {
  const out: Record<string, unknown> = { ...data };
  for (const k of keys) delete out[k];
  return out as Partial<T>;
}

@Injectable()
export class PimRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  private get db(): Db {
    return this.drizzle.db;
  }

  // ── Product types ─────────────────────────────────────────────────────────
  listProductTypes() {
    return this.db
      .select()
      .from(productTypes)
      .where(isNull(productTypes.deletedAt))
      .orderBy(asc(productTypes.sortOrder));
  }

  // ── Groups ────────────────────────────────────────────────────────────────
  listGroups() {
    return this.db.select().from(attributeGroups).orderBy(asc(attributeGroups.sortOrder));
  }

  // ── Sets (+ members + brand scoping) ──────────────────────────────────────
  async listAttributeSets() {
    return this.db
      .select()
      .from(attributeSets)
      .where(isNull(attributeSets.deletedAt))
      .orderBy(asc(attributeSets.name));
  }

  async getSetAttributes(setId: string) {
    return this.db
      .select({
        member: attributeSetAttributes,
        attribute: attributes,
        group: attributeGroups,
      })
      .from(attributeSetAttributes)
      .innerJoin(attributes, eq(attributeSetAttributes.attributeId, attributes.id))
      .leftJoin(attributeGroups, eq(attributeSetAttributes.groupId, attributeGroups.id))
      .where(eq(attributeSetAttributes.attributeSetId, setId))
      .orderBy(asc(attributeSetAttributes.sortOrder));
  }

  async getSetBrandIds(setIds: string[]) {
    if (!setIds.length) return [] as Array<{ attributeSetId: string; brandId: string }>;
    return this.db
      .select({ attributeSetId: attributeSetBrands.attributeSetId, brandId: attributeSetBrands.brandId })
      .from(attributeSetBrands)
      .where(inArray(attributeSetBrands.attributeSetId, setIds));
  }

  async getAttributeOptions(attributeIds: string[]) {
    if (!attributeIds.length) return [] as Array<{ attributeId: string; value: string }>;
    return this.db
      .select({ attributeId: attributeValues.attributeId, value: attributeValues.value })
      .from(attributeValues)
      .where(inArray(attributeValues.attributeId, attributeIds))
      .orderBy(asc(attributeValues.sortOrder));
  }

  // ── Templates ──────────────────────────────────────────────────────────────
  listTemplates() {
    return this.db
      .select()
      .from(productTemplates)
      .where(isNull(productTemplates.deletedAt))
      .orderBy(asc(productTemplates.sortOrder));
  }

  async getTemplate(id: string) {
    const [row] = await this.db
      .select()
      .from(productTemplates)
      .where(and(eq(productTemplates.id, id), isNull(productTemplates.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  // ── Resolution helpers ─────────────────────────────────────────────────────
  async getProductTypeForCategory(categoryId: string) {
    const [row] = await this.db
      .select()
      .from(categoryProductTypes)
      .where(eq(categoryProductTypes.categoryId, categoryId))
      .limit(1);
    return row?.productTypeId ?? null;
  }

  async getSetsForType(typeId: string) {
    return this.db
      .select()
      .from(attributeSets)
      .where(and(eq(attributeSets.productTypeId, typeId), isNull(attributeSets.deletedAt)));
  }

  async getBrandById(brandId: string) {
    const [row] = await this.db.select().from(brands).where(eq(brands.id, brandId)).limit(1);
    return row ?? null;
  }

  // ── Product extension ──────────────────────────────────────────────────────
  async getExtension(productId: string) {
    const [row] = await this.db
      .select()
      .from(pimProductExtensions)
      .where(eq(pimProductExtensions.productId, productId))
      .limit(1);
    return row ?? null;
  }

  async upsertExtension(productId: string, data: Omit<Partial<typeof pimProductExtensions.$inferInsert>, 'productId'>) {
    const safe = stripKeys(data, ['productId']);
    const [row] = await this.db
      .insert(pimProductExtensions)
      .values({ productId, ...safe })
      .onConflictDoUpdate({ target: pimProductExtensions.productId, set: { ...safe, updatedAt: new Date() } })
      .returning();
    return row;
  }

  // ── Typed attribute values ─────────────────────────────────────────────────
  async getAttributeValuesForProduct(productId: string) {
    return this.db.select().from(productAttributeValues).where(eq(productAttributeValues.productId, productId));
  }

  async upsertAttributeValue(
    productId: string,
    attributeId: string,
    locale: string,
    value: { valueText?: string | null; valueNumber?: string | null; valueBoolean?: boolean | null; valueJson?: unknown },
  ) {
    const [row] = await this.db
      .insert(productAttributeValues)
      .values({ productId, attributeId, locale, ...value })
      .onConflictDoUpdate({
        target: [productAttributeValues.productId, productAttributeValues.attributeId, productAttributeValues.locale],
        set: { ...value, updatedAt: new Date() },
      })
      .returning();
    return row;
  }

  // ── Content ────────────────────────────────────────────────────────────────
  async getContent(productId: string) {
    return this.db.select().from(productContent).where(eq(productContent.productId, productId)).orderBy(asc(productContent.sortOrder));
  }

  async upsertContent(productId: string, section: string, items: unknown, opts?: { locale?: string; generatedByAi?: boolean }) {
    const locale = opts?.locale ?? 'en';
    const [row] = await this.db
      .insert(productContent)
      .values({ productId, section, items: items as never, locale, generatedByAi: opts?.generatedByAi ?? false })
      .onConflictDoUpdate({
        target: [productContent.productId, productContent.section, productContent.locale],
        set: { items: items as never, generatedByAi: opts?.generatedByAi ?? false, updatedAt: new Date() },
      })
      .returning();
    return row;
  }

  // ── Compliance ─────────────────────────────────────────────────────────────
  async getCompliance(productId: string) {
    const [row] = await this.db.select().from(productCompliance).where(eq(productCompliance.productId, productId)).limit(1);
    return row ?? null;
  }

  async upsertCompliance(productId: string, data: Omit<Partial<typeof productCompliance.$inferInsert>, 'productId'>) {
    const safe = stripKeys(data, ['productId', 'createdBy', 'updatedBy', 'deletedBy']);
    const [row] = await this.db
      .insert(productCompliance)
      .values({ productId, ...safe })
      .onConflictDoUpdate({ target: productCompliance.productId, set: { ...safe, updatedAt: new Date() } })
      .returning();
    return row;
  }

  // ── Media ──────────────────────────────────────────────────────────────────
  async getMedia(productId: string) {
    return this.db
      .select({
        id: productMedia.id,
        productId: productMedia.productId,
        assetId: productMedia.assetId,
        role: productMedia.role,
        variantId: productMedia.variantId,
        sortOrder: productMedia.sortOrder,
        createdAt: productMedia.createdAt,
        updatedAt: productMedia.updatedAt,
        url: mediaAssets.publicUrl,
        alt: mediaAssets.altText,
      })
      .from(productMedia)
      .innerJoin(mediaAssets, eq(mediaAssets.id, productMedia.assetId))
      .where(eq(productMedia.productId, productId))
      .orderBy(asc(productMedia.sortOrder));
  }

  /** Variant ids that actually belong to this product — used to reject cross-product mappings. */
  async variantIdsForProduct(productId: string): Promise<string[]> {
    const rows = await this.db
      .select({ id: productVariants.id })
      .from(productVariants)
      .where(eq(productVariants.productId, productId));
    return rows.map((r) => r.id);
  }

  /** Media asset ids that exist, out of the given candidates. */
  async existingAssetIds(assetIds: string[]): Promise<string[]> {
    if (!assetIds.length) return [];
    const rows = await this.db
      .select({ id: mediaAssets.id })
      .from(mediaAssets)
      .where(inArray(mediaAssets.id, assetIds));
    return rows.map((r) => r.id);
  }

  async addMedia(productId: string, assetId: string, role: string, variantId?: string | null, sortOrder = 0) {
    const [row] = await this.db
      .insert(productMedia)
      .values({ productId, assetId, role, variantId: variantId ?? null, sortOrder })
      .onConflictDoNothing()
      .returning();
    return row;
  }

  async removeMedia(id: string) {
    await this.db.delete(productMedia).where(eq(productMedia.id, id));
    return { ok: true };
  }

  async replaceMedia(
    productId: string,
    items: Array<{ assetId: string; role: string; variantId?: string | null; sortOrder?: number }>,
  ) {
    await this.db.delete(productMedia).where(eq(productMedia.productId, productId));
    if (!items.length) return [];
    return this.db
      .insert(productMedia)
      .values(
        items.map((m, i) => ({
          productId,
          assetId: m.assetId,
          role: m.role,
          variantId: m.variantId ?? null,
          sortOrder: m.sortOrder ?? i,
        })),
      )
      .returning();
  }

  // ── Specifications ─────────────────────────────────────────────────────────
  async getSpecifications(productId: string) {
    return this.db
      .select()
      .from(productSpecifications)
      .where(eq(productSpecifications.productId, productId))
      .orderBy(asc(productSpecifications.sortOrder));
  }

  async replaceSpecifications(
    productId: string,
    rows: Array<{ key: string; value: string; sortOrder?: number; group?: string | null }>,
  ) {
    await this.db.delete(productSpecifications).where(eq(productSpecifications.productId, productId));
    if (!rows.length) return [];
    return this.db
      .insert(productSpecifications)
      .values(
        rows.map((r, i) => ({
          productId,
          specKey: r.key,
          specValue: r.value,
          specGroup: r.group ?? null,
          sortOrder: r.sortOrder ?? i,
        })),
      )
      .returning();
  }

  async setProductCollections(productId: string, collectionIds: string[]) {
    await this.db.delete(collectionProducts).where(eq(collectionProducts.productId, productId));
    if (!collectionIds.length) return { ok: true, count: 0 };
    await this.db.insert(collectionProducts).values(
      collectionIds.map((collectionId, i) => ({
        collectionId,
        productId,
        sortOrder: i,
      })),
    );
    return { ok: true, count: collectionIds.length };
  }

  // ── SEO ────────────────────────────────────────────────────────────────────
  async getSeo(productId: string) {
    const [row] = await this.db.select().from(productSeo).where(eq(productSeo.productId, productId)).limit(1);
    return row ?? null;
  }

  async upsertSeo(productId: string, data: Omit<Partial<typeof productSeo.$inferInsert>, 'productId'>) {
    const safe = stripKeys(data, ['productId', 'seoScore', 'approvedBy', 'createdBy', 'updatedBy', 'deletedBy']);
    const [row] = await this.db
      .insert(productSeo)
      .values({ productId, ...safe })
      .onConflictDoUpdate({ target: productSeo.productId, set: { ...safe, updatedAt: new Date() } })
      .returning();
    return row;
  }

  // ── Gifting ────────────────────────────────────────────────────────────────
  async getGifting(productId: string) {
    const [row] = await this.db.select().from(productGifting).where(eq(productGifting.productId, productId)).limit(1);
    return row ?? null;
  }

  async upsertGifting(productId: string, data: Omit<Partial<typeof productGifting.$inferInsert>, 'productId'>) {
    const safe = stripKeys(data, ['productId']);
    const [row] = await this.db
      .insert(productGifting)
      .values({ productId, ...safe })
      .onConflictDoUpdate({ target: productGifting.productId, set: { ...safe, updatedAt: new Date() } })
      .returning();
    return row;
  }

  // ── Search meta ────────────────────────────────────────────────────────────
  async getSearchMeta(productId: string) {
    const [row] = await this.db.select().from(productSearchMeta).where(eq(productSearchMeta.productId, productId)).limit(1);
    return row ?? null;
  }

  async upsertSearchMeta(productId: string, data: Omit<Partial<typeof productSearchMeta.$inferInsert>, 'productId'>) {
    const safe = stripKeys(data, ['productId']);
    const [row] = await this.db
      .insert(productSearchMeta)
      .values({ productId, ...safe })
      .onConflictDoUpdate({ target: productSearchMeta.productId, set: { ...safe, updatedAt: new Date() } })
      .returning();
    return row;
  }

  // ── Intelligence ───────────────────────────────────────────────────────────
  async getIntelligence(productId: string) {
    const [row] = await this.db.select().from(productIntelligence).where(eq(productIntelligence.productId, productId)).limit(1);
    return row ?? null;
  }

  async upsertIntelligence(productId: string, data: Partial<typeof productIntelligence.$inferInsert>) {
    const [row] = await this.db
      .insert(productIntelligence)
      .values({ productId, ...data })
      .onConflictDoUpdate({ target: productIntelligence.productId, set: { ...data, updatedAt: new Date() } })
      .returning();
    return row;
  }

  // ── Activity ───────────────────────────────────────────────────────────────
  async logActivity(productId: string, event: string, payload: Record<string, unknown>, actor?: string | null) {
    const [row] = await this.db
      .insert(productActivity)
      .values({ productId, event, payload, actor: actor ?? null })
      .returning();
    return row;
  }

  async getActivity(productId: string, limit = 50) {
    return this.db
      .select()
      .from(productActivity)
      .where(eq(productActivity.productId, productId))
      .orderBy(asc(productActivity.createdAt))
      .limit(limit);
  }

  // ── Families ───────────────────────────────────────────────────────────────
  listFamilies() {
    return this.db
      .select()
      .from(productFamilies)
      .where(isNull(productFamilies.deletedAt))
      .orderBy(asc(productFamilies.name));
  }

  async createFamily(data: typeof productFamilies.$inferInsert) {
    const [row] = await this.db.insert(productFamilies).values(data).returning();
    return row;
  }

  // ── Category lookup for extension defaults ─────────────────────────────────
  async getCategory(id: string) {
    const [row] = await this.db.select().from(categories).where(eq(categories.id, id)).limit(1);
    return row ?? null;
  }

  // ── Catalog rules ──────────────────────────────────────────────────────────
  listRules() {
    return this.db
      .select()
      .from(catalogRules)
      .where(isNull(catalogRules.deletedAt))
      .orderBy(asc(catalogRules.priority), asc(catalogRules.name));
  }

  async getRule(id: string) {
    const [row] = await this.db.select().from(catalogRules).where(eq(catalogRules.id, id)).limit(1);
    return row ?? null;
  }

  async createRule(data: typeof catalogRules.$inferInsert) {
    const [row] = await this.db.insert(catalogRules).values(data).returning();
    return row;
  }

  async updateRule(id: string, data: Partial<typeof catalogRules.$inferInsert>) {
    const [row] = await this.db
      .update(catalogRules)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(catalogRules.id, id))
      .returning();
    return row;
  }

  async softDeleteRule(id: string) {
    const [row] = await this.db
      .update(catalogRules)
      .set({ deletedAt: new Date(), isActive: false, updatedAt: new Date() })
      .where(eq(catalogRules.id, id))
      .returning();
    return row;
  }

  async listActiveRulesMatching(input: {
    categoryId?: string | null;
    productTypeId?: string | null;
    brandId?: string | null;
  }) {
    const rows = await this.db
      .select()
      .from(catalogRules)
      .where(and(eq(catalogRules.isActive, true), isNull(catalogRules.deletedAt)))
      .orderBy(asc(catalogRules.priority));

    return rows.filter((r) => {
      if (r.scope === 'global') return true;
      if (r.scope === 'category' && input.categoryId && r.categoryId === input.categoryId) return true;
      if (r.scope === 'product_type' && input.productTypeId && r.productTypeId === input.productTypeId) return true;
      if (r.scope === 'brand' && input.brandId && r.brandId === input.brandId) return true;
      return false;
    });
  }

  // ── Brand PIM defaults ─────────────────────────────────────────────────────
  async getBrandDefaults(brandId: string) {
    const [row] = await this.db.select().from(brandPimDefaults).where(eq(brandPimDefaults.brandId, brandId)).limit(1);
    return row ?? null;
  }

  async upsertBrandDefaults(brandId: string, data: Omit<Partial<typeof brandPimDefaults.$inferInsert>, 'brandId'>) {
    const safe = stripKeys(data, ['brandId', 'createdBy', 'updatedBy', 'deletedBy']);
    const [row] = await this.db
      .insert(brandPimDefaults)
      .values({ brandId, ...safe })
      .onConflictDoUpdate({ target: brandPimDefaults.brandId, set: { ...safe, updatedAt: new Date() } })
      .returning();
    return row;
  }

  // ── Catalog structure CRUD ─────────────────────────────────────────────────
  async createProductType(data: typeof productTypes.$inferInsert) {
    const [row] = await this.db.insert(productTypes).values(data).returning();
    return row;
  }

  async updateProductType(id: string, data: Partial<typeof productTypes.$inferInsert>) {
    const [row] = await this.db
      .update(productTypes)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(productTypes.id, id))
      .returning();
    return row;
  }

  async createAttributeGroup(data: typeof attributeGroups.$inferInsert) {
    const [row] = await this.db.insert(attributeGroups).values(data).returning();
    return row;
  }

  async updateAttributeGroup(id: string, data: Partial<typeof attributeGroups.$inferInsert>) {
    const [row] = await this.db
      .update(attributeGroups)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(attributeGroups.id, id))
      .returning();
    return row;
  }

  listAttributes() {
    return this.db.select().from(attributes).orderBy(asc(attributes.name));
  }

  async createAttribute(data: { code: string; name: string; type?: string; options?: string[] }) {
    const [row] = await this.db
      .insert(attributes)
      .values({ code: data.code, name: data.name, type: data.type ?? 'select' })
      .returning();
    if (data.options?.length && row) {
      for (let i = 0; i < data.options.length; i++) {
        await this.db
          .insert(attributeValues)
          .values({ attributeId: row.id, value: data.options[i]!, sortOrder: i })
          .onConflictDoNothing();
      }
    }
    return row;
  }

  async updateAttribute(id: string, data: { code?: string; name?: string; type?: string }) {
    const patch: Partial<typeof attributes.$inferInsert> = {};
    if (data.code != null) patch.code = data.code;
    if (data.name != null) patch.name = data.name;
    if (data.type != null) patch.type = data.type;
    const [row] = await this.db.update(attributes).set(patch).where(eq(attributes.id, id)).returning();
    return row;
  }

  async createAttributeSet(data: typeof attributeSets.$inferInsert) {
    const [row] = await this.db.insert(attributeSets).values(data).returning();
    return row;
  }

  async updateAttributeSet(id: string, data: Partial<typeof attributeSets.$inferInsert>) {
    const [row] = await this.db
      .update(attributeSets)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(attributeSets.id, id))
      .returning();
    return row;
  }

  async addSetAttribute(data: typeof attributeSetAttributes.$inferInsert) {
    const [row] = await this.db.insert(attributeSetAttributes).values(data).onConflictDoNothing().returning();
    return row;
  }

  async removeSetAttribute(setId: string, attributeId: string) {
    await this.db
      .delete(attributeSetAttributes)
      .where(and(eq(attributeSetAttributes.attributeSetId, setId), eq(attributeSetAttributes.attributeId, attributeId)));
    return { ok: true };
  }

  async setBrandScopes(setId: string, brandIds: string[]) {
    await this.db.delete(attributeSetBrands).where(eq(attributeSetBrands.attributeSetId, setId));
    for (const brandId of brandIds) {
      await this.db.insert(attributeSetBrands).values({ attributeSetId: setId, brandId });
    }
    return { ok: true };
  }

  async createTemplate(data: typeof productTemplates.$inferInsert) {
    const [row] = await this.db.insert(productTemplates).values(data).returning();
    return row;
  }

  async updateTemplate(id: string, data: Partial<typeof productTemplates.$inferInsert>) {
    const [row] = await this.db
      .update(productTemplates)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(productTemplates.id, id))
      .returning();
    return row;
  }

  async setCategoryProductType(categoryId: string, productTypeId: string) {
    const [row] = await this.db
      .insert(categoryProductTypes)
      .values({ categoryId, productTypeId })
      .onConflictDoUpdate({
        target: categoryProductTypes.categoryId,
        set: { productTypeId, updatedAt: new Date() },
      })
      .returning();
    return row;
  }
}
