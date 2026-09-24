import {
  pgTable,
  varchar,
  text,
  boolean,
  integer,
  numeric,
  uuid,
  jsonb,
  timestamp,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';
import { id, timestamps, softDelete, auditColumns, versionColumn } from './_shared';
import { users } from './auth';
import { discoveryDimensions } from './discovery';

export const categories = pgTable(
  'categories',
  {
    id: id(),
    name: varchar('name', { length: 100 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull(),
    description: text('description'),
    imageUrl: text('image_url'),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    isFeatured: boolean('is_featured').notNull().default(false),
    metaTitle: varchar('meta_title', { length: 255 }),
    metaDescription: text('meta_description'),
    parentId: uuid('parent_id'),
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    uniqueIndex('uq_categories_slug').on(table.slug).where(sql`deleted_at IS NULL`),
    index('idx_categories_active').on(table.isActive),
    index('idx_categories_featured').on(table.isFeatured),
    index('idx_categories_parent').on(table.parentId),
  ],
);

export const subcategories = pgTable(
  'subcategories',
  {
    id: id(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id),
    name: varchar('name', { length: 100 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull(),
    description: text('description'),
    imageUrl: text('image_url'),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    uniqueIndex('uq_subcategories_slug').on(table.slug).where(sql`deleted_at IS NULL`),
    index('idx_subcategories_category').on(table.categoryId),
  ],
);

export const brands = pgTable(
  'brands',
  {
    id: id(),
    name: varchar('name', { length: 100 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull(),
    description: text('description'),
    logoUrl: text('logo_url'),
    logoDarkUrl: text('logo_dark_url'),
    logoLightUrl: text('logo_light_url'),
    bannerUrl: text('banner_url'),
    brandColor: varchar('brand_color', { length: 32 }),
    categoryBadge: varchar('category_badge', { length: 40 }),
    isOfficialPartner: boolean('is_official_partner').notNull().default(false),
    showOnHomepage: boolean('show_on_homepage').notNull().default(false),
    websiteUrl: text('website_url'),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    metaTitle: varchar('meta_title', { length: 255 }),
    metaDescription: text('meta_description'),
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    uniqueIndex('uq_brands_slug').on(table.slug).where(sql`deleted_at IS NULL`),
  ],
);

export const products = pgTable(
  'products',
  {
    id: id(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id),
    subcategoryId: uuid('subcategory_id').references(() => subcategories.id),
    brandId: uuid('brand_id').references(() => brands.id),
    name: varchar('name', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull(),
    description: text('description'),
    shortDescription: varchar('short_description', { length: 500 }),
    basePrice: numeric('base_price', { precision: 12, scale: 2 }).notNull(),
    compareAtPrice: numeric('compare_at_price', { precision: 12, scale: 2 }),
    hsnCode: varchar('hsn_code', { length: 20 }),
    gstRate: numeric('gst_rate', { precision: 5, scale: 2 }).notNull().default('18.00'),
    isActive: boolean('is_active').notNull().default(false),
    isFeatured: boolean('is_featured').notNull().default(false),
    metaTitle: varchar('meta_title', { length: 255 }),
    metaDescription: text('meta_description'),
    canonicalUrl: text('canonical_url'),
    ogImageUrl: text('og_image_url'),
    schemaMarkup: jsonb('schema_markup'),
    viewCount: integer('view_count').notNull().default(0),
    trendingScore: numeric('trending_score', { precision: 10, scale: 4 }).notNull().default('0'),
    popularityScore: numeric('popularity_score', { precision: 10, scale: 4 }).notNull().default('0'),
    customerInterestScore: numeric('customer_interest_score', { precision: 10, scale: 4 }).notNull().default('0'),
    ageMin: integer('age_min'),
    ageMax: integer('age_max'),
    safetyCertifications: jsonb('safety_certifications'),
    averageRating: numeric('average_rating', { precision: 3, scale: 2 }),
    reviewCount: integer('review_count').notNull().default(0),
    pdpContent: jsonb('pdp_content').$type<Record<string, unknown>>(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    status: varchar('status', { length: 30 }).notNull().default('draft'),
    unpublishedChanges: boolean('unpublished_changes').notNull().default(false),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    approvedBy: uuid('approved_by'),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    scheduledPublishAt: timestamp('scheduled_publish_at', { withTimezone: true }),
    scheduledUnpublishAt: timestamp('scheduled_unpublish_at', { withTimezone: true }),
    rejectedAt: timestamp('rejected_at', { withTimezone: true }),
    rejectedBy: uuid('rejected_by'),
    rejectionReason: text('rejection_reason'),
    ...versionColumn,
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    uniqueIndex('uq_products_slug').on(table.slug).where(sql`deleted_at IS NULL`),
    index('idx_products_category_active').on(table.categoryId, table.isActive),
    index('idx_products_brand').on(table.brandId),
    index('idx_products_featured').on(table.isFeatured),
    index('idx_products_status_updated').on(table.status, table.updatedAt),
    index('idx_products_subcategory').on(table.subcategoryId),
  ],
);

// Wizard autosave drafts per step.
export const productDrafts = pgTable(
  'product_drafts',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    step: varchar('step', { length: 30 }).notNull(),
    data: jsonb('data').notNull().default({}).$type<Record<string, unknown>>(),
    status: varchar('status', { length: 20 }).notNull().default('draft'),
    version: integer('version').notNull().default(1),
    updatedBy: uuid('updated_by'),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_product_drafts_product_step').on(table.productId, table.step),
    index('idx_product_drafts_step_updated').on(table.step, table.updatedAt),
  ],
);

// Classification assignments using discovery_dimensions.
export const productClassifications = pgTable(
  'product_classifications',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    dimensionType: varchar('dimension_type', { length: 50 }).notNull(),
    dimensionId: uuid('dimension_id')
      .notNull()
      .references(() => discoveryDimensions.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_product_classification').on(table.productId, table.dimensionType, table.dimensionId),
    index('idx_product_classification_dimension').on(table.dimensionType, table.dimensionId),
  ],
);

// Category-scoped attribute definitions (required, units, validation, etc).
export const categoryAttributeDefinitions = pgTable(
  'category_attribute_definitions',
  {
    id: id(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    attributeId: uuid('attribute_id')
      .notNull()
      .references(() => attributes.id, { onDelete: 'cascade' }),
    required: boolean('required').notNull().default(false),
    unit: varchar('unit', { length: 30 }),
    dataType: varchar('data_type', { length: 20 }).notNull().default('text'),
    validation: jsonb('validation').notNull().default({}).$type<Record<string, unknown>>(),
    filterable: boolean('filterable').notNull().default(true),
    sortable: boolean('sortable').notNull().default(false),
    searchWeight: integer('search_weight').notNull().default(0),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_category_attribute_definition').on(table.categoryId, table.attributeId),
    index('idx_category_attribute_definitions_category').on(table.categoryId),
  ],
);

// Variant option axes (Color/Size/etc) + values + mapping to variants for a deterministic matrix.
export const productOptions = pgTable(
  'product_options',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    code: varchar('code', { length: 50 }).notNull(),
    name: varchar('name', { length: 100 }).notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_product_option_code').on(table.productId, table.code),
    index('idx_product_options_product').on(table.productId, table.sortOrder),
  ],
);

export const productOptionValues = pgTable(
  'product_option_values',
  {
    id: id(),
    optionId: uuid('option_id')
      .notNull()
      .references(() => productOptions.id, { onDelete: 'cascade' }),
    value: varchar('value', { length: 100 }).notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_product_option_value').on(table.optionId, table.value),
    index('idx_product_option_values_option').on(table.optionId, table.sortOrder),
  ],
);

export const variantOptionValues = pgTable(
  'variant_option_values',
  {
    id: id(),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade' }),
    optionId: uuid('option_id')
      .notNull()
      .references(() => productOptions.id, { onDelete: 'cascade' }),
    optionValueId: uuid('option_value_id')
      .notNull()
      .references(() => productOptionValues.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_variant_option_value').on(table.variantId, table.optionId),
    index('idx_variant_option_values_option_value').on(table.optionId, table.optionValueId),
  ],
);

export const productImages = pgTable(
  'product_images',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id'),
    url: text('url').notNull(),
    alt: varchar('alt', { length: 255 }),
    width: integer('width'),
    height: integer('height'),
    blurHash: varchar('blur_hash', { length: 100 }),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (table) => [
    index('idx_product_images_product').on(table.productId),
    index('idx_product_images_variant').on(table.variantId),
  ],
);

export const productVideos = pgTable(
  'product_videos',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    thumbnailUrl: text('thumbnail_url'),
    title: varchar('title', { length: 255 }),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (table) => [index('idx_product_videos_product').on(table.productId)],
);

export const productVariants = pgTable(
  'product_variants',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    sku: varchar('sku', { length: 100 }).notNull().unique(),
    barcode: varchar('barcode', { length: 100 }),
    /** Manufacturer part number — ADR-011 */
    mpn: varchar('mpn', { length: 100 }),
    price: numeric('price', { precision: 12, scale: 2 }).notNull(),
    compareAtPrice: numeric('compare_at_price', { precision: 12, scale: 2 }),
    mrp: numeric('mrp', { precision: 12, scale: 2 }),
    costPrice: numeric('cost_price', { precision: 12, scale: 2 }),
    weightGrams: integer('weight_grams'),
    lengthCm: numeric('length_cm', { precision: 8, scale: 2 }),
    widthCm: numeric('width_cm', { precision: 8, scale: 2 }),
    heightCm: numeric('height_cm', { precision: 8, scale: 2 }),
    packageType: varchar('package_type', { length: 40 }),
    isFragile: boolean('is_fragile').notNull().default(false),
    codAvailable: boolean('cod_available').notNull().default(true),
    attributes: jsonb('attributes').notNull().default({}),
    isDefault: boolean('is_default').notNull().default(false),
    /** Catalog sellability — disabled variants stay listed but are not sellable. */
    isActive: boolean('is_active').notNull().default(true),
    /** new | active | disabled — New until product publish promotes to active. */
    lifecycleStatus: varchar('lifecycle_status', { length: 20 }).notNull().default('new'),
    ...timestamps,
    ...softDelete,
  },
  (table) => [index('idx_variants_product').on(table.productId)],
);

export const attributes = pgTable(
  'attributes',
  {
    id: id(),
    /** Canonical identifier — only code used in rules, forms, search, AI, APIs. No aliases. */
    code: varchar('code', { length: 80 }).notNull(),
    name: varchar('name', { length: 100 }).notNull().unique(),
    type: varchar('type', { length: 20 }).notNull().default('select'),
    ...timestamps,
  },
  (table) => [uniqueIndex('uq_attributes_code').on(table.code)],
);

export const attributeValues = pgTable(
  'attribute_values',
  {
    id: id(),
    attributeId: uuid('attribute_id')
      .notNull()
      .references(() => attributes.id, { onDelete: 'cascade' }),
    value: varchar('value', { length: 100 }).notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (table) => [
    index('idx_attribute_values_attr').on(table.attributeId),
    uniqueIndex('uq_attribute_values_attr_value').on(table.attributeId, table.value),
  ],
);

export const productAttributes = pgTable(
  'product_attributes',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    attributeId: uuid('attribute_id')
      .notNull()
      .references(() => attributes.id),
    value: text('value').notNull(),
    ...timestamps,
  },
  (table) => [
    index('idx_product_attributes_product').on(table.productId),
    uniqueIndex('uq_product_attribute').on(table.productId, table.attributeId),
  ],
);

export const productRelations = pgTable(
  'product_relations',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    relatedProductId: uuid('related_product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    type: varchar('type', { length: 30 }).notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    source: varchar('source', { length: 20 }).notNull().default('manual'),
    priority: integer('priority').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [
    index('idx_product_relations_product').on(table.productId),
    index('idx_product_relations_related').on(table.relatedProductId),
    uniqueIndex('uq_product_relation').on(table.productId, table.relatedProductId, table.type),
  ],
);

export const collections = pgTable(
  'collections',
  {
    id: id(),
    name: varchar('name', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull(),
    description: text('description'),
    imageUrl: text('image_url'),
    collectionType: varchar('collection_type', { length: 30 }).notNull().default('manual'),
    rules: jsonb('rules').$type<Record<string, unknown>>(),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    uniqueIndex('uq_collections_slug').on(table.slug).where(sql`deleted_at IS NULL`),
  ],
);

export const collectionProducts = pgTable(
  'collection_products',
  {
    id: id(),
    collectionId: uuid('collection_id')
      .notNull()
      .references(() => collections.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_collection_product').on(table.collectionId, table.productId),
    index('idx_collection_products_collection').on(table.collectionId),
  ],
);

export const tags = pgTable(
  'tags',
  {
    id: id(),
    name: varchar('name', { length: 100 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull().unique(),
    ...timestamps,
  },
  (table) => [index('idx_tags_slug').on(table.slug)],
);

export const productTags = pgTable(
  'product_tags',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_product_tag').on(table.productId, table.tagId),
    index('idx_product_tags_tag').on(table.tagId),
  ],
);

export const recentlyViewed = pgTable(
  'recently_viewed',
  {
    id: id(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    guestId: varchar('guest_id', { length: 255 }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    viewedAt: timestamp('viewed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_recently_viewed_user_product').on(table.userId, table.productId),
    index('idx_recently_viewed_guest').on(table.guestId),
    index('idx_recently_viewed_product').on(table.productId),
    // Exactly one of user_id / guest_id is set per row, so a single unique over
    // both would treat every NULL as distinct and dedupe nothing. Two partial
    // uniques give the upsert a real conflict target for each visitor kind.
    uniqueIndex('uq_recently_viewed_user_product')
      .on(table.userId, table.productId)
      .where(sql`user_id IS NOT NULL`),
    uniqueIndex('uq_recently_viewed_guest_product')
      .on(table.guestId, table.productId)
      .where(sql`guest_id IS NOT NULL`),
    // The read is "this visitor, newest first, LIMIT 8" — which the
    // (user_id, product_id) index above cannot order.
    index('idx_recently_viewed_user_recent')
      .on(table.userId, table.viewedAt.desc())
      .where(sql`user_id IS NOT NULL`),
    index('idx_recently_viewed_guest_recent')
      .on(table.guestId, table.viewedAt.desc())
      .where(sql`guest_id IS NOT NULL`),
    index('idx_recently_viewed_viewed_at').on(table.viewedAt),
  ],
);

export const productDocuments = pgTable(
  'product_documents',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 255 }).notNull(),
    url: text('url').notNull(),
    documentType: varchar('document_type', { length: 50 }).notNull().default('manual'),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
    ...softDelete,
  },
  (table) => [index('idx_product_documents_product').on(table.productId)],
);

export const productSpecifications = pgTable(
  'product_specifications',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    specKey: varchar('spec_key', { length: 100 }).notNull(),
    specValue: text('spec_value').notNull(),
    /** Optional display group — ADR-011 */
    specGroup: varchar('spec_group', { length: 100 }),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (table) => [index('idx_product_specifications_product').on(table.productId)],
);


export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, { fields: [products.categoryId], references: [categories.id] }),
  brand: one(brands, { fields: [products.brandId], references: [brands.id] }),
  variants: many(productVariants),
  images: many(productImages),
  videos: many(productVideos),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  subcategories: many(subcategories),
  products: many(products),
}));
