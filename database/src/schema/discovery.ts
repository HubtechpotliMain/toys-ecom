import {
  pgTable,
  varchar,
  text,
  boolean,
  integer,
  uuid,
  jsonb,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { id, timestamps } from './_shared';
import { products } from './catalog';

export const discoveryDimensions = pgTable(
  'discovery_dimensions',
  {
    id: id(),
    type: varchar('type', { length: 30 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull(),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    icon: varchar('icon', { length: 50 }),
    imageUrl: text('image_url'),
    parentId: uuid('parent_id'),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    heroTitle: varchar('hero_title', { length: 255 }),
    heroSubtitle: text('hero_subtitle'),
    heroImageUrl: text('hero_image_url'),
    buyingGuide: text('buying_guide'),
    faq: jsonb('faq').$type<Array<{ question: string; answer: string }>>(),
    seoTitle: varchar('seo_title', { length: 255 }),
    seoDescription: text('seo_description'),
    canonicalPath: text('canonical_path'),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_discovery_dimensions_type_slug').on(table.type, table.slug),
    index('idx_discovery_dimensions_type').on(table.type),
    index('idx_discovery_dimensions_active').on(table.isActive),
  ],
);

export const discoveryDimensionProducts = pgTable(
  'discovery_dimension_products',
  {
    dimensionId: uuid('dimension_id')
      .notNull()
      .references(() => discoveryDimensions.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => [
    uniqueIndex('uq_discovery_dimension_product').on(table.dimensionId, table.productId),
    index('idx_discovery_dimension_products_dimension').on(table.dimensionId),
  ],
);
