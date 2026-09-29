import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, exists, inArray, isNull, ne, sql } from 'drizzle-orm';
import {
  brands,
  categories,
  categoryAttributeDefinitions,
  collectionProducts,
  collections,
  createDatabase,
  discoveryDimensions,
  inventory,
  productClassifications,
  productDrafts,
  productImages,
  productMedia,
  mediaAssets,
  productTags,
  productVariants,
  productOptions,
  productOptionValues,
  variantOptionValues,
  products,
  attributes,
  tags,
  orderItems,
  subcategories,
  type DbTransaction,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

type Executor = ReturnType<typeof createDatabase>['db'] | DbTransaction;

@Injectable()
export class PlmRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  async dashboardKpis() {
    const [totals] = await this.db
      .select({
        total: sql<number>`count(*)::int`,
        draft: sql<number>`sum(case when ${products.status} = 'draft' then 1 else 0 end)::int`,
        pendingApproval: sql<number>`sum(case when ${products.status} = 'pending_approval' then 1 else 0 end)::int`,
        approved: sql<number>`sum(case when ${products.status} = 'approved' then 1 else 0 end)::int`,
        published: sql<number>`sum(case when ${products.status} = 'published' then 1 else 0 end)::int`,
        archived: sql<number>`sum(case when ${products.status} = 'archived' then 1 else 0 end)::int`,
        rejected: sql<number>`sum(case when ${products.status} = 'changes_requested' then 1 else 0 end)::int`,
        active: sql<number>`sum(case when ${products.status} = 'published' and ${products.isActive} = true then 1 else 0 end)::int`,
      })
      .from(products)
      .where(isNull(products.deletedAt));

    const [lowStock] = await this.db
      .select({ count: sql<number>`count(distinct ${products.id})::int` })
      .from(products)
      .innerJoin(productVariants, eq(productVariants.productId, products.id))
      .innerJoin(inventory, eq(inventory.variantId, productVariants.id))
      .where(
        and(
          isNull(products.deletedAt),
          isNull(productVariants.deletedAt),
          sql`${inventory.quantity} - ${inventory.reservedQuantity} > 0`,
          sql`${inventory.quantity} - ${inventory.reservedQuantity} <= coalesce(${inventory.lowStockThreshold}, 5)`,
        ),
      );

    const [outOfStock] = await this.db
      .select({ count: sql<number>`count(distinct ${products.id})::int` })
      .from(products)
      .innerJoin(productVariants, eq(productVariants.productId, products.id))
      .innerJoin(inventory, eq(inventory.variantId, productVariants.id))
      .where(
        and(
          isNull(products.deletedAt),
          isNull(productVariants.deletedAt),
          sql`${inventory.quantity} - ${inventory.reservedQuantity} <= 0`,
        ),
      );

    // Missing SEO: metaTitle/metaDescription null or empty
    const [missingSeo] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(products)
      .where(
        and(
          isNull(products.deletedAt),
          sql`(coalesce(${products.metaTitle}, '') = '' OR coalesce(${products.metaDescription}, '') = '')`,
        ),
      );

    const [missingImages] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(products)
      .leftJoin(productImages, eq(productImages.productId, products.id))
      .where(and(isNull(products.deletedAt)))
      .groupBy(products.id)
      .having(sql`count(${productImages.id}) = 0`)
      .then((rows) => [{ count: rows.length }]);

    const [missingVariants] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(products)
      .leftJoin(productVariants, and(eq(productVariants.productId, products.id), isNull(productVariants.deletedAt)))
      .where(and(isNull(products.deletedAt)))
      .groupBy(products.id)
      .having(sql`count(${productVariants.id}) = 0`)
      .then((rows) => [{ count: rows.length }]);

    const [missingPricing] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(products)
      .where(and(isNull(products.deletedAt), sql`${products.basePrice} <= 0`));

    const [[catCount], [brandCount], [collCount]] = await Promise.all([
      this.db.select({ count: sql<number>`count(*)::int` }).from(categories).where(isNull(categories.deletedAt)),
      this.db.select({ count: sql<number>`count(*)::int` }).from(brands).where(isNull(brands.deletedAt)),
      this.db.select({ count: sql<number>`count(*)::int` }).from(collections).where(isNull(collections.deletedAt)),
    ]);

    return {
      totalProducts: totals?.total ?? 0,
      draftProducts: totals?.draft ?? 0,
      pendingApproval: totals?.pendingApproval ?? 0,
      publishedProducts: totals?.published ?? 0,
      activeProducts: totals?.active ?? 0,
      rejectedProducts: totals?.rejected ?? 0,
      archivedProducts: totals?.archived ?? 0,
      lowStockProducts: lowStock?.count ?? 0,
      outOfStockProducts: outOfStock?.count ?? 0,
      missingSeo: missingSeo?.count ?? 0,
      missingImages: missingImages?.count ?? 0,
      missingVariants: missingVariants?.count ?? 0,
      missingPricing: missingPricing?.count ?? 0,
      categoriesCount: catCount?.count ?? 0,
      brandsCount: brandCount?.count ?? 0,
      collectionsCount: collCount?.count ?? 0,
    };
  }

  createdPerMonth(months = 12) {
    // Bound + inline as literal so Postgres does not need to infer a bound-param INTERVAL type
    const safeMonths = Math.max(1, Math.min(60, Math.floor(Number(months) || 12)));
    return this.db.execute(sql`
      SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS key,
             COUNT(*)::int AS value
      FROM products
      WHERE deleted_at IS NULL
        AND created_at >= (CURRENT_DATE - (${sql.raw(String(safeMonths))} * INTERVAL '1 month'))
      GROUP BY 1
      ORDER BY 1 ASC
    `) as unknown as Promise<Array<{ key: string; value: number }>>;
  }

  statusDistribution() {
    return this.db
      .select({ key: products.status, value: sql<number>`count(*)::int` })
      .from(products)
      .where(isNull(products.deletedAt))
      .groupBy(products.status)
      .orderBy(desc(sql`count(*)`));
  }

  categoryDistribution(limit = 10) {
    return this.db
      .select({ key: categories.name, value: sql<number>`count(${products.id})::int` })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(isNull(products.deletedAt))
      .groupBy(categories.name)
      .orderBy(desc(sql`count(${products.id})`))
      .limit(limit);
  }

  brandDistribution(limit = 10) {
    return this.db
      .select({ key: sql<string>`coalesce(${brands.name}, 'Unbranded')`, value: sql<number>`count(${products.id})::int` })
      .from(products)
      .leftJoin(brands, eq(products.brandId, brands.id))
      .where(isNull(products.deletedAt))
      .groupBy(sql`coalesce(${brands.name}, 'Unbranded')`)
      .orderBy(desc(sql`count(${products.id})`))
      .limit(limit);
  }

  recentlyEdited(limit = 10) {
    return this.db
      .select({ id: products.id, name: products.name, slug: products.slug, status: products.status, updatedAt: products.updatedAt })
      .from(products)
      .where(isNull(products.deletedAt))
      .orderBy(desc(products.updatedAt))
      .limit(limit);
  }

  upsertDraft(productId: string, step: string, data: Record<string, unknown>, updatedBy?: string, executor?: Executor) {
    return (executor ?? this.db)
      .insert(productDrafts)
      .values({ productId, step, data, updatedBy } as never)
      .onConflictDoUpdate({
        target: [productDrafts.productId, productDrafts.step],
        set: { data, updatedBy: updatedBy ?? null, version: sql`${productDrafts.version} + 1`, updatedAt: new Date() },
      })
      .returning();
  }

  listDraftSteps(productId: string) {
    return this.db
      .select({ step: productDrafts.step })
      .from(productDrafts)
      .where(eq(productDrafts.productId, productId));
  }

  getDraft(productId: string, step: string) {
    return this.db
      .select()
      .from(productDrafts)
      .where(and(eq(productDrafts.productId, productId), eq(productDrafts.step, step)))
      .limit(1);
  }

  setProductStatus(productId: string, status: string, approvedBy?: string) {
    const patch: Record<string, unknown> = { status, updatedAt: new Date() };
    if (status === 'approved') patch['approvedAt'] = new Date();
    if (status === 'approved' && approvedBy) patch['approvedBy'] = approvedBy;
    if (status === 'archived') patch['archivedAt'] = new Date();
    if (status === 'published') patch['publishedAt'] = new Date();
    return this.db.update(products).set(patch as never).where(eq(products.id, productId)).returning();
  }

  private buildSearchConds(filters: {
    q?: string;
    status?: string;
    categoryId?: string;
    brandId?: string;
    collectionId?: string;
    tag?: string;
    visibility?: string;
  }) {
    const conds = [isNull(products.deletedAt)];
    if (filters.status) conds.push(eq(products.status, filters.status));
    if (filters.categoryId) conds.push(eq(products.categoryId, filters.categoryId));
    if (filters.brandId) conds.push(eq(products.brandId, filters.brandId));
    if (filters.visibility === 'active') conds.push(eq(products.isActive, true));
    if (filters.visibility === 'inactive') conds.push(eq(products.isActive, false));
    if (filters.collectionId) {
      conds.push(
        exists(
          this.db
            .select({ id: collectionProducts.id })
            .from(collectionProducts)
            .where(
              and(
                eq(collectionProducts.productId, products.id),
                eq(collectionProducts.collectionId, filters.collectionId),
              ),
            ),
        ),
      );
    }
    if (filters.tag) {
      const tagQ = `%${filters.tag}%`;
      conds.push(
        exists(
          this.db
            .select({ id: productTags.id })
            .from(productTags)
            .innerJoin(tags, eq(tags.id, productTags.tagId))
            .where(
              and(
                eq(productTags.productId, products.id),
                sql`(${tags.name} ILIKE ${tagQ} OR ${tags.slug} ILIKE ${tagQ})`,
              ),
            ),
        ),
      );
    }
    if (filters.q) {
      const q = `%${filters.q}%`;
      conds.push(
        sql`(
          ${products.name} ILIKE ${q}
          OR ${products.slug} ILIKE ${q}
          OR ${brands.name} ILIKE ${q}
          OR EXISTS (
            SELECT 1 FROM product_variants pv
            WHERE pv.product_id = ${products.id}
              AND pv.deleted_at IS NULL
              AND (pv.sku ILIKE ${q} OR coalesce(pv.barcode, '') ILIKE ${q})
          )
        )`,
      );
    }
    return conds;
  }

  listForSearch(filters: {
    q?: string;
    status?: string;
    categoryId?: string;
    brandId?: string;
    collectionId?: string;
    tag?: string;
    visibility?: string;
    limit: number;
    offset: number;
  }) {
    const conds = this.buildSearchConds(filters);
    return this.db
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        status: products.status,
        isActive: products.isActive,
        basePrice: products.basePrice,
        brandName: brands.name,
        updatedAt: products.updatedAt,
      })
      .from(products)
      .leftJoin(brands, eq(products.brandId, brands.id))
      .where(and(...conds))
      .orderBy(desc(products.updatedAt))
      .limit(filters.limit)
      .offset(filters.offset);
  }

  countForSearch(filters: {
    q?: string;
    status?: string;
    categoryId?: string;
    brandId?: string;
    collectionId?: string;
    tag?: string;
    visibility?: string;
  }) {
    const conds = this.buildSearchConds(filters);
    return this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(products)
      .leftJoin(brands, eq(products.brandId, brands.id))
      .where(and(...conds));
  }

  primaryImages(productIds: string[]) {
    if (!productIds.length) return Promise.resolve([]);
    return this.db
      .select({ productId: productImages.productId, url: productImages.url })
      .from(productImages)
      .where(inArray(productImages.productId, productIds))
      .orderBy(asc(productImages.productId), asc(productImages.sortOrder));
  }

  getClassifications(productId: string) {
    return this.db
      .select({
        id: productClassifications.id,
        dimensionType: productClassifications.dimensionType,
        dimensionId: productClassifications.dimensionId,
        dimensionName: discoveryDimensions.name,
        dimensionSlug: discoveryDimensions.slug,
      })
      .from(productClassifications)
      .innerJoin(discoveryDimensions, eq(discoveryDimensions.id, productClassifications.dimensionId))
      .where(eq(productClassifications.productId, productId))
      .orderBy(sql`${productClassifications.dimensionType} asc`, sql`${discoveryDimensions.name} asc`);
  }

  setClassifications(productId: string, items: Array<{ dimensionType: string; dimensionId: string }>) {
    return this.db.transaction(async (tx) => {
      await tx.delete(productClassifications).where(eq(productClassifications.productId, productId));
      if (items.length) {
        await tx.insert(productClassifications).values(
          items.map((i) => ({ productId, dimensionType: i.dimensionType, dimensionId: i.dimensionId })),
        );
      }
      return tx
        .select()
        .from(productClassifications)
        .where(eq(productClassifications.productId, productId));
    });
  }

  listCategoryAttributeDefinitions(categoryId: string) {
    return this.db
      .select({
        id: categoryAttributeDefinitions.id,
        categoryId: categoryAttributeDefinitions.categoryId,
        attributeId: categoryAttributeDefinitions.attributeId,
        attributeName: attributes.name,
        required: categoryAttributeDefinitions.required,
        unit: categoryAttributeDefinitions.unit,
        dataType: categoryAttributeDefinitions.dataType,
        validation: categoryAttributeDefinitions.validation,
        filterable: categoryAttributeDefinitions.filterable,
        sortable: categoryAttributeDefinitions.sortable,
        searchWeight: categoryAttributeDefinitions.searchWeight,
        sortOrder: categoryAttributeDefinitions.sortOrder,
        updatedAt: categoryAttributeDefinitions.updatedAt,
      })
      .from(categoryAttributeDefinitions)
      .innerJoin(attributes, eq(attributes.id, categoryAttributeDefinitions.attributeId))
      .where(eq(categoryAttributeDefinitions.categoryId, categoryId))
      .orderBy(sql`${categoryAttributeDefinitions.sortOrder} asc`, sql`${attributes.name} asc`);
  }

  upsertCategoryAttributeDefinition(input: typeof categoryAttributeDefinitions.$inferInsert) {
    return this.db
      .insert(categoryAttributeDefinitions)
      .values(input)
      .onConflictDoUpdate({
        target: [categoryAttributeDefinitions.categoryId, categoryAttributeDefinitions.attributeId],
        set: { ...input, updatedAt: new Date() } as never,
      })
      .returning();
  }

  deleteCategoryAttributeDefinition(id: string) {
    return this.db.delete(categoryAttributeDefinitions).where(eq(categoryAttributeDefinitions.id, id));
  }

  listProductOptions(productId: string) {
    return this.db
      .select()
      .from(productOptions)
      .where(eq(productOptions.productId, productId))
      .orderBy(sql`${productOptions.sortOrder} asc`, sql`${productOptions.name} asc`);
  }

  upsertProductOption(productId: string, input: { code: string; name: string; sortOrder?: number }) {
    return this.db
      .insert(productOptions)
      .values({ productId, code: input.code, name: input.name, sortOrder: input.sortOrder ?? 0 })
      .onConflictDoUpdate({
        target: [productOptions.productId, productOptions.code],
        set: { name: input.name, sortOrder: input.sortOrder ?? 0, updatedAt: new Date() } as never,
      })
      .returning();
  }

  listOptionValues(optionId: string) {
    return this.db
      .select()
      .from(productOptionValues)
      .where(eq(productOptionValues.optionId, optionId))
      .orderBy(sql`${productOptionValues.sortOrder} asc`, sql`${productOptionValues.value} asc`);
  }

  upsertOptionValue(optionId: string, input: { value: string; sortOrder?: number }) {
    return this.db
      .insert(productOptionValues)
      .values({ optionId, value: input.value, sortOrder: input.sortOrder ?? 0 })
      .onConflictDoUpdate({
        target: [productOptionValues.optionId, productOptionValues.value],
        set: { sortOrder: input.sortOrder ?? 0, updatedAt: new Date() } as never,
      })
      .returning();
  }

  async generateVariantsFromOptions(productId: string) {
    const [product] = await this.db
      .select({ id: products.id, slug: products.slug, basePrice: products.basePrice })
      .from(products)
      .where(and(eq(products.id, productId), isNull(products.deletedAt)))
      .limit(1);
    if (!product) return { created: 0 };

    const options = await this.db
      .select({ id: productOptions.id, code: productOptions.code, name: productOptions.name, sortOrder: productOptions.sortOrder })
      .from(productOptions)
      .where(eq(productOptions.productId, productId))
      .orderBy(sql`${productOptions.sortOrder} asc`);
    if (!options.length) return { created: 0 };

    const values = await this.db
      .select({ id: productOptionValues.id, optionId: productOptionValues.optionId, value: productOptionValues.value, sortOrder: productOptionValues.sortOrder })
      .from(productOptionValues)
      .where(inArray(productOptionValues.optionId, options.map((o) => o.id)))
      .orderBy(sql`${productOptionValues.sortOrder} asc`);

    const valuesByOption = new Map<string, Array<{ id: string; value: string }>>();
    for (const v of values) {
      const arr = valuesByOption.get(v.optionId) ?? [];
      arr.push({ id: v.id, value: v.value });
      valuesByOption.set(v.optionId, arr);
    }
    // Only axes with at least one value participate in the matrix.
    // Empty Color/Size/Material options must not abort generation entirely.
    const optList = options
      .map((o) => ({ ...o, values: valuesByOption.get(o.id) ?? [] }))
      .filter((o) => o.values.length > 0);
    if (!optList.length) return { created: 0 };

    const existing = await this.db
      .select({
        variantId: variantOptionValues.variantId,
        optionId: variantOptionValues.optionId,
        optionValueId: variantOptionValues.optionValueId,
      })
      .from(variantOptionValues)
      .innerJoin(productVariants, eq(productVariants.id, variantOptionValues.variantId))
      .where(and(eq(productVariants.productId, productId), isNull(productVariants.deletedAt)));

    const keyByVariant = new Map<string, string[]>();
    for (const r of existing) {
      const arr = keyByVariant.get(r.variantId) ?? [];
      arr.push(`${r.optionId}:${r.optionValueId}`);
      keyByVariant.set(r.variantId, arr);
    }
    const existingKeys = new Set<string>();
    for (const arr of keyByVariant.values()) existingKeys.add(arr.sort().join('|'));

    const combos: Array<Array<{ optionId: string; optionValueId: string; code: string; value: string }>> = [];

    const walk = (idx: number, acc: Array<{ optionId: string; optionValueId: string; code: string; value: string }>) => {
      if (idx === optList.length) { combos.push(acc); return; }
      const o = optList[idx]!;
      for (const v of o.values) {
        walk(idx + 1, [...acc, { optionId: o.id, optionValueId: v.id, code: o.code, value: v.value }]);
      }
    };
    walk(0, []);

    let created = 0;
    const [existingPrice] = await this.db
      .select({ price: productVariants.price, mrp: productVariants.mrp })
      .from(productVariants)
      .where(and(eq(productVariants.productId, productId), isNull(productVariants.deletedAt)))
      .orderBy(asc(productVariants.createdAt))
      .limit(1);
    const defaultPrice = existingPrice?.price ?? product.basePrice;
    const defaultMrp = existingPrice?.mrp ?? null;

    await this.db.transaction(async (tx) => {
      for (const combo of combos) {
        const key = combo.map((c) => `${c.optionId}:${c.optionValueId}`).sort().join('|');
        if (existingKeys.has(key)) continue;

        const attr: Record<string, string> = {};
        for (const c of combo) attr[c.code] = c.value;

        const skuBase = `${product.slug}-${combo.map((c) => c.value).join('-')}`
          .toUpperCase()
          .replace(/[^A-Z0-9-]/g, '-')
          .replace(/-+/g, '-')
          .slice(0, 80);
        const sku = `${skuBase}-${created + 1}`.slice(0, 100);

        const [variant] = await tx
          .insert(productVariants)
          .values({
            productId,
            sku,
            price: defaultPrice,
            mrp: defaultMrp,
            attributes: attr,
            isDefault: false,
            isActive: true,
            lifecycleStatus: 'new',
          } as never)
          .returning();
        if (!variant) continue;

        await tx.insert(variantOptionValues).values(
          combo.map((c) => ({
            variantId: variant.id,
            optionId: c.optionId,
            optionValueId: c.optionValueId,
          })),
        );

        // Ensure inventory row exists (quantity 0 by default).
        await tx
          .insert(inventory)
          .values({ variantId: variant.id, quantity: 0, reservedQuantity: 0 } as never)
          .onConflictDoNothing();

        created += 1;
        existingKeys.add(key);
      }
    });

    return { created };
  }

  async renameOptionValue(valueId: string, newValue: string) {
    const trimmed = newValue.trim();
    if (!trimmed) return null;

    const [row] = await this.db
      .select({
        id: productOptionValues.id,
        optionId: productOptionValues.optionId,
        value: productOptionValues.value,
        optionCode: productOptions.code,
        productId: productOptions.productId,
      })
      .from(productOptionValues)
      .innerJoin(productOptions, eq(productOptions.id, productOptionValues.optionId))
      .where(eq(productOptionValues.id, valueId))
      .limit(1);
    if (!row) return null;

    const oldValue = row.value;
    if (oldValue === trimmed) return { id: row.id, value: trimmed, changed: false };

    const [dup] = await this.db
      .select({ id: productOptionValues.id })
      .from(productOptionValues)
      .where(
        and(
          eq(productOptionValues.optionId, row.optionId),
          eq(productOptionValues.value, trimmed),
          ne(productOptionValues.id, valueId),
        ),
      )
      .limit(1);
    if (dup) throw new Error('OPTION_VALUE_DUPLICATE');

    await this.db
      .update(productOptionValues)
      .set({ value: trimmed, updatedAt: new Date() })
      .where(eq(productOptionValues.id, valueId));

    const linked = await this.db
      .select({ variantId: variantOptionValues.variantId, attributes: productVariants.attributes })
      .from(variantOptionValues)
      .innerJoin(productVariants, eq(productVariants.id, variantOptionValues.variantId))
      .where(and(eq(variantOptionValues.optionValueId, valueId), isNull(productVariants.deletedAt)));

    for (const v of linked) {
      const attrs = { ...((v.attributes as Record<string, unknown>) ?? {}) };
      attrs[row.optionCode] = trimmed;
      await this.db
        .update(productVariants)
        .set({ attributes: attrs, updatedAt: new Date() } as never)
        .where(eq(productVariants.id, v.variantId));
    }

    return { id: row.id, value: trimmed, oldValue, productId: row.productId, changed: true, variantsUpdated: linked.length };
  }

  async optionValueUsage(valueId: string) {
    const linked = await this.db
      .select({
        variantId: productVariants.id,
        sku: productVariants.sku,
        isActive: productVariants.isActive,
        lifecycleStatus: productVariants.lifecycleStatus,
      })
      .from(variantOptionValues)
      .innerJoin(productVariants, eq(productVariants.id, variantOptionValues.variantId))
      .where(and(eq(variantOptionValues.optionValueId, valueId), isNull(productVariants.deletedAt)));

    const variantIds = linked.map((v) => v.variantId);
    let orderedIds = new Set<string>();
    if (variantIds.length) {
      const ordered = await this.db
        .selectDistinct({ variantId: orderItems.variantId })
        .from(orderItems)
        .where(inArray(orderItems.variantId, variantIds));
      orderedIds = new Set(ordered.map((r) => r.variantId));
    }

    return linked.map((v) => ({
      ...v,
      hasOrders: orderedIds.has(v.variantId),
    }));
  }

  async removeOptionValueSafely(valueId: string) {
    const usage = await this.optionValueUsage(valueId);
    const ordered = usage.filter((u) => u.hasOrders);
    const unlocked = usage.filter((u) => !u.hasOrders);

    let disabled = 0;
    let deleted = 0;

    for (const v of ordered) {
      await this.db
        .update(productVariants)
        .set({ isActive: false, lifecycleStatus: 'disabled', updatedAt: new Date() } as never)
        .where(eq(productVariants.id, v.variantId));
      disabled += 1;
    }

    for (const v of unlocked) {
      await this.db
        .update(productVariants)
        .set({ deletedAt: new Date(), isActive: false, lifecycleStatus: 'disabled', updatedAt: new Date() } as never)
        .where(eq(productVariants.id, v.variantId));
      deleted += 1;
    }

    // Only delete the option value row when no ordered variants remain linked.
    if (!ordered.length) {
      await this.db.delete(productOptionValues).where(eq(productOptionValues.id, valueId));
      return { removedValue: true, disabled, deleted, keptValue: false };
    }

    return { removedValue: false, disabled, deleted, keptValue: true };
  }

  async listVariantsLifecycle(productId: string) {
    const variants = await this.db
      .select({
        id: productVariants.id,
        sku: productVariants.sku,
        barcode: productVariants.barcode,
        price: productVariants.price,
        compareAtPrice: productVariants.compareAtPrice,
        mrp: productVariants.mrp,
        costPrice: productVariants.costPrice,
        attributes: productVariants.attributes,
        isDefault: productVariants.isDefault,
        isActive: productVariants.isActive,
        lifecycleStatus: productVariants.lifecycleStatus,
        createdAt: productVariants.createdAt,
        updatedAt: productVariants.updatedAt,
        stockQty: inventory.quantity,
      })
      .from(productVariants)
      .leftJoin(inventory, eq(inventory.variantId, productVariants.id))
      .where(and(eq(productVariants.productId, productId), isNull(productVariants.deletedAt)))
      .orderBy(asc(productVariants.createdAt));

    const pimImages = await this.db
      .select({
        variantId: productMedia.variantId,
        url: mediaAssets.publicUrl,
        sortOrder: productMedia.sortOrder,
      })
      .from(productMedia)
      .innerJoin(mediaAssets, eq(mediaAssets.id, productMedia.assetId))
      .where(
        and(eq(productMedia.productId, productId), sql`${productMedia.variantId} is not null`),
      )
      .orderBy(asc(productMedia.sortOrder));

    const imageByVariant = new Map<string, string>();
    for (const img of pimImages) {
      if (img.variantId && img.url && !imageByVariant.has(img.variantId)) {
        imageByVariant.set(img.variantId, img.url);
      }
    }

    if (imageByVariant.size === 0) {
      const images = await this.db
        .select({ variantId: productImages.variantId, url: productImages.url })
        .from(productImages)
        .where(and(eq(productImages.productId, productId), sql`${productImages.variantId} is not null`));

      for (const img of images) {
        if (img.variantId && !imageByVariant.has(img.variantId)) imageByVariant.set(img.variantId, img.url);
      }
    }

    const ids = variants.map((v) => v.id);
    let orderedIds = new Set<string>();
    if (ids.length) {
      const ordered = await this.db
        .selectDistinct({ variantId: orderItems.variantId })
        .from(orderItems)
        .where(inArray(orderItems.variantId, ids));
      orderedIds = new Set(ordered.map((r) => r.variantId));
    }

    return variants.map((v) => {
      const priceNum = Number(v.price ?? 0);
      const hasImage = imageByVariant.has(v.id);
      const hasBarcode = Boolean(v.barcode?.trim());
      const hasPrice = priceNum > 0;
      let health: 'complete' | 'missing_price' | 'missing_barcode' | 'missing_image' = 'complete';
      if (!hasPrice) health = 'missing_price';
      else if (!hasBarcode) health = 'missing_barcode';
      else if (!hasImage) health = 'missing_image';

      return {
        ...v,
        imageUrl: imageByVariant.get(v.id) ?? null,
        hasOrders: orderedIds.has(v.id),
        locked: orderedIds.has(v.id),
        health,
      };
    });
  }

  async promoteNewVariantsOnPublish(productId: string) {
    await this.db
      .update(productVariants)
      .set({ lifecycleStatus: 'active', updatedAt: new Date() } as never)
      .where(
        and(
          eq(productVariants.productId, productId),
          eq(productVariants.lifecycleStatus, 'new'),
          eq(productVariants.isActive, true),
          isNull(productVariants.deletedAt),
        ),
      );
  }

  async applyVariantConfig(
    productId: string,
    input: {
      renames?: Array<{ valueId: string; newValue: string }>;
      adds?: Array<{ optionId: string; value: string; sortOrder?: number }>;
      removes?: Array<{ valueId: string }>;
      createMissing?: boolean;
    },
  ) {
    const summary = {
      renamed: 0,
      added: 0,
      removed: 0,
      disabled: 0,
      deletedVariants: 0,
      created: 0,
    };

    for (const r of input.renames ?? []) {
      const res = await this.renameOptionValue(r.valueId, r.newValue);
      if (res?.changed) summary.renamed += 1;
    }

    for (const a of input.adds ?? []) {
      await this.upsertOptionValue(a.optionId, { value: a.value.trim(), sortOrder: a.sortOrder });
      summary.added += 1;
    }

    for (const rem of input.removes ?? []) {
      const res = await this.removeOptionValueSafely(rem.valueId);
      if (res.removedValue) summary.removed += 1;
      summary.disabled += res.disabled;
      summary.deletedVariants += res.deleted;
    }

    if (input.createMissing !== false) {
      const gen = await this.generateVariantsFromOptions(productId);
      summary.created = gen.created;
    }

    return summary;
  }

  async replaceProductImages(productId: string, items: Array<{ url: string; alt?: string | null; sortOrder: number; variantId?: string | null }>) {
    return this.db.transaction(async (tx) => {
      await tx.delete(productImages).where(eq(productImages.productId, productId));
      if (items.length) {
        await tx.insert(productImages).values(
          items.map((i) => ({
            productId,
            url: i.url,
            alt: i.alt ?? null,
            sortOrder: i.sortOrder,
            variantId: i.variantId ?? null,
          })),
        );
      }
      return tx.select().from(productImages).where(eq(productImages.productId, productId)).orderBy(sql`${productImages.sortOrder} asc`);
    });
  }

  completenessSignals(productId: string) {
    return this.db.execute(sql`
      SELECT
        (SELECT COUNT(*)::int FROM product_images WHERE product_id = ${productId}) AS image_count,
        (SELECT COUNT(*)::int FROM product_variants WHERE product_id = ${productId} AND deleted_at IS NULL) AS variant_count,
        (SELECT COUNT(*)::int FROM inventory i
           JOIN product_variants v ON v.id = i.variant_id
         WHERE v.product_id = ${productId}
        ) AS inventory_rows,
        (SELECT COUNT(*)::int FROM ai_generated_content
         WHERE entity_type = 'product' AND entity_id = ${productId} AND status = 'approved' AND content_type IN ('description','short_description')
        ) AS ai_desc_approved,
        (SELECT COUNT(*)::int FROM ai_generated_content
         WHERE entity_type = 'product' AND entity_id = ${productId} AND status = 'approved' AND content_type = 'product_tags'
        ) AS ai_tags_approved
    `) as unknown as Promise<Array<{ image_count: number; variant_count: number; inventory_rows: number; ai_desc_approved: number; ai_tags_approved: number }>>;
  }

  private toMoney(value: unknown, fallback = '0'): string {
    if (value == null || value === '') return fallback;
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return n.toFixed(2);
  }

  private async uniqueSku(base: string, executor?: Executor) {
    const db = executor ?? this.db;
    const cleaned = (base || 'SKU').replace(/[^a-zA-Z0-9-_]/g, '-').slice(0, 80) || 'SKU';
    let candidate = `${cleaned}-DEFAULT`.slice(0, 100);
    for (let i = 0; i < 8; i++) {
      const [existing] = await db
        .select({ id: productVariants.id })
        .from(productVariants)
        .where(eq(productVariants.sku, candidate))
        .limit(1);
      if (!existing) return candidate;
      candidate = `${cleaned}-${Date.now().toString(36).slice(-4)}${i}`.slice(0, 100);
    }
    return `${cleaned}-${Math.random().toString(36).slice(2, 8)}`.slice(0, 100);
  }

  /** Ensure a default variant + inventory row exist (single-SKU publish path). */
  async ensureDefaultVariantAndInventory(
    productId: string,
    opts?: { price?: unknown; compareAtPrice?: unknown; initialStock?: number },
    executor?: Executor,
  ) {
    const db = executor ?? this.db;
    const [product] = await db
      .select({
        id: products.id,
        slug: products.slug,
        basePrice: products.basePrice,
        compareAtPrice: products.compareAtPrice,
      })
      .from(products)
      .where(and(eq(products.id, productId), isNull(products.deletedAt)))
      .limit(1);
    if (!product) return null;

    const variants = await db
      .select()
      .from(productVariants)
      .where(and(eq(productVariants.productId, productId), isNull(productVariants.deletedAt)));

    let variant = variants.find((v) => v.isDefault) ?? variants[0] ?? null;
    if (!variant) {
      const price = this.toMoney(opts?.price ?? product.basePrice, '0.00');
      const compareAt =
        opts?.compareAtPrice != null && opts.compareAtPrice !== ''
          ? this.toMoney(opts.compareAtPrice)
          : product.compareAtPrice
            ? String(product.compareAtPrice)
            : null;
      const sku = await this.uniqueSku(product.slug, db);
      const [created] = await db
        .insert(productVariants)
        .values({
          productId,
          sku,
          price,
          compareAtPrice: compareAt,
          isDefault: true,
          attributes: {},
        } as never)
        .returning();
      variant = created ?? null;
    }

    if (!variant) return null;

    const [inv] = await db.select().from(inventory).where(eq(inventory.variantId, variant.id)).limit(1);
    if (!inv) {
      await db.insert(inventory).values({
        variantId: variant.id,
        quantity: Math.max(0, Math.floor(opts?.initialStock ?? 0)),
        reservedQuantity: 0,
        lowStockThreshold: 5,
      });
    }

    return { variantId: variant.id, sku: variant.sku };
  }

  /** Category a subcategory belongs to, or null when it does not exist / is deleted. */
  async findSubcategoryCategory(subcategoryId: string) {
    const [row] = await this.db
      .select({ id: subcategories.id, categoryId: subcategories.categoryId })
      .from(subcategories)
      .where(and(eq(subcategories.id, subcategoryId), isNull(subcategories.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  /** Live (non-deleted) product owning a slug, with the fields idempotent draft reuse needs. */
  async findLiveProductBySlug(slug: string) {
    const [row] = await this.db
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        status: products.status,
        createdBy: products.createdBy,
        createdAt: products.createdAt,
      })
      .from(products)
      .where(and(sql`lower(${products.slug}) = lower(${slug})`, isNull(products.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  /**
   * Product row + default variant + inventory + 'basic' wizard draft in ONE
   * transaction. Either the whole skeleton exists afterwards or nothing does —
   * a half-created product (row without variant, or variant without stock row)
   * is exactly the "stuck draft" the wizard could not recover from.
   */
  async createDraftProductAtomic(
    values: typeof products.$inferInsert,
    opts: { initialStock: number; draftData: Record<string, unknown>; adminUserId?: string },
  ) {
    return this.db.transaction(async (tx) => {
      const [created] = await tx.insert(products).values(values).returning();
      if (!created) throw new Error('Product insert returned no row');
      const skeleton = await this.ensureDefaultVariantAndInventory(
        created.id,
        { price: values.basePrice, compareAtPrice: values.compareAtPrice, initialStock: opts.initialStock },
        tx,
      );
      await this.upsertDraft(created.id, 'basic', opts.draftData, opts.adminUserId, tx);
      return { product: created, skeleton };
    });
  }

  findOtherProductBySlug(slug: string, excludeProductId: string) {
    const normalized = slug?.trim();
    if (!normalized) return Promise.resolve(null);
    return this.db
      .select({ id: products.id, name: products.name, slug: products.slug })
      .from(products)
      .where(and(eq(products.slug, normalized), isNull(products.deletedAt), ne(products.id, excludeProductId)))
      .limit(1)
      .then(([row]) => row ?? null);
  }

  findVariantSkuConflict(sku: string, excludeProductId: string) {
    const normalized = sku?.trim();
    if (!normalized) return Promise.resolve(null);
    return this.db
      .select({
        variantId: productVariants.id,
        sku: productVariants.sku,
        productId: productVariants.productId,
        productName: products.name,
      })
      .from(productVariants)
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(
        and(
          eq(productVariants.sku, normalized),
          isNull(productVariants.deletedAt),
          isNull(products.deletedAt),
          ne(productVariants.productId, excludeProductId),
        ),
      )
      .limit(1)
      .then(([row]) => row ?? null);
  }

  findVariantBarcodeConflict(barcode: string, excludeProductId: string) {
    const normalized = barcode?.trim();
    if (!normalized) return Promise.resolve(null);
    return this.db
      .select({
        variantId: productVariants.id,
        barcode: productVariants.barcode,
        productId: productVariants.productId,
        productName: products.name,
      })
      .from(productVariants)
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(
        and(
          eq(productVariants.barcode, normalized),
          isNull(productVariants.deletedAt),
          isNull(products.deletedAt),
          ne(productVariants.productId, excludeProductId),
        ),
      )
      .limit(1)
      .then(([row]) => row ?? null);
  }

  listProductVariants(productId: string) {
    return this.db
      .select({ id: productVariants.id, sku: productVariants.sku, barcode: productVariants.barcode })
      .from(productVariants)
      .where(and(eq(productVariants.productId, productId), isNull(productVariants.deletedAt)));
  }

  async updateDefaultVariantPricing(
    productId: string,
    input: { price?: unknown; compareAtPrice?: unknown },
  ) {
    const variants = await this.db
      .select()
      .from(productVariants)
      .where(and(eq(productVariants.productId, productId), isNull(productVariants.deletedAt)));
    // Single-SKU products only. On a multi-variant product the product-level
    // price is a roll-up, not an authority: mirroring it onto the default
    // variant meant every autosave of the Product Details step silently reset
    // that variant's own selling price and MRP, which is exactly the "I changed
    // it and it came back" report. Per-variant pricing is edited on the
    // Variants / Pricing steps and nothing else may overwrite it.
    if (variants.length > 1) return null;
    const variant = variants.find((v) => v.isDefault) ?? variants[0];
    if (!variant) return null;

    const patch: Partial<typeof productVariants.$inferInsert> = { updatedAt: new Date() };
    if (input.price != null && input.price !== '') patch.price = this.toMoney(input.price);
    if (input.compareAtPrice !== undefined) {
      patch.compareAtPrice =
        input.compareAtPrice == null || input.compareAtPrice === ''
          ? null
          : this.toMoney(input.compareAtPrice);
      // `mrp` is the canonical variant MRP; `compare_at_price` is the legacy
      // column the assembler still falls back to. Keep them in step for the
      // single-SKU path, but never clear `mrp` from here — emptying the
      // Details field must not wipe an MRP set on the Pricing step.
      if (patch.compareAtPrice != null) patch.mrp = patch.compareAtPrice;
    }
    const [updated] = await this.db
      .update(productVariants)
      .set(patch)
      .where(eq(productVariants.id, variant.id))
      .returning();
    return updated ?? null;
  }
}

