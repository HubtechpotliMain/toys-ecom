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
import { id, timestamps, softDelete } from './_shared';
import { users } from './auth';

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
    metaTitle: varchar('meta_title', { length: 255 }),
    metaDescription: text('meta_description'),
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    uniqueIndex('uq_categories_slug').on(table.slug).where(sql`deleted_at IS NULL`),
    index('idx_categories_active').on(table.isActive),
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
    websiteUrl: text('website_url'),
    isActive: boolean('is_active').notNull().default(true),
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
    status: varchar('status', { length: 30 }).notNull().default('draft'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    unpublishedChanges: boolean('unpublished_changes').notNull().default(false),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    metaTitle: varchar('meta_title', { length: 255 }),
    metaDescription: text('meta_description'),
    canonicalUrl: text('canonical_url'),
    ogImageUrl: text('og_image_url'),
    schemaMarkup: jsonb('schema_markup'),
    viewCount: integer('view_count').notNull().default(0),
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    uniqueIndex('uq_products_slug').on(table.slug).where(sql`deleted_at IS NULL`),
    index('idx_products_category_active').on(table.categoryId, table.isActive),
    index('idx_products_brand').on(table.brandId),
    index('idx_products_featured').on(table.isFeatured),
    index('idx_products_status').on(table.status),
    index('idx_products_unpublished_changes').on(table.unpublishedChanges),
  ],
);

export const productImages = pgTable(
  'product_images',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    alt: varchar('alt', { length: 255 }),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (table) => [index('idx_product_images_product').on(table.productId)],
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
    price: numeric('price', { precision: 12, scale: 2 }).notNull(),
    compareAtPrice: numeric('compare_at_price', { precision: 12, scale: 2 }),
    costPrice: numeric('cost_price', { precision: 12, scale: 2 }),
    mrp: numeric('mrp', { precision: 12, scale: 2 }),
    weightGrams: integer('weight_grams'),
    attributes: jsonb('attributes').notNull().default({}),
    isDefault: boolean('is_default').notNull().default(false),
    ...timestamps,
    ...softDelete,
  },
  (table) => [index('idx_variants_product').on(table.productId)],
);

export const attributes = pgTable(
  'attributes',
  {
    id: id(),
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
  (table) => [index('idx_attribute_values_attr').on(table.attributeId)],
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
    ...timestamps,
  },
  (table) => [
    index('idx_product_relations_product').on(table.productId),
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
  (table) => [uniqueIndex('uq_product_tag').on(table.productId, table.tagId)],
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
  ],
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
