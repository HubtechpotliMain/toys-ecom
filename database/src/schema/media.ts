import { pgTable, varchar, text, integer, boolean, uuid, jsonb, uniqueIndex, index, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { id, timestamps, softDelete, auditColumns, metadataColumn } from './_shared';

export const mediaFolders = pgTable(
  'media_folders',
  {
    id: id(),
    parentId: uuid('parent_id'),
    name: varchar('name', { length: 120 }).notNull(),
    path: varchar('path', { length: 600 }).notNull(),
    color: varchar('color', { length: 20 }),
    icon: varchar('icon', { length: 50 }),
    description: text('description'),
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    uniqueIndex('uq_media_folders_path').on(table.path).where(sql`deleted_at IS NULL`),
    index('idx_media_folders_parent').on(table.parentId),
  ],
);

export const mediaAssets = pgTable(
  'media_assets',
  {
    id: id(),
    folderId: uuid('folder_id'),
    r2Key: varchar('r2_key', { length: 800 }).notNull(),
    publicUrl: text('public_url').notNull(),
    filename: varchar('filename', { length: 255 }).notNull(),
    originalFilename: varchar('original_filename', { length: 255 }),
    mimeType: varchar('mime_type', { length: 100 }).notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    width: integer('width'),
    height: integer('height'),
    durationMs: integer('duration_ms'),
    etag: varchar('etag', { length: 200 }),
    sha256: varchar('sha256', { length: 64 }),
    phash: varchar('phash', { length: 64 }),
    altText: text('alt_text'),
    caption: text('caption'),
    blurHash: varchar('blur_hash', { length: 255 }),
    isFavorite: boolean('is_favorite').notNull().default(false),
    trashedAt: timestamp('trashed_at', { withTimezone: true }),
    assetType: varchar('asset_type', { length: 30 }).notNull().default('image'),
    status: varchar('status', { length: 30 }).notNull().default('active'),
    ...metadataColumn,
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    uniqueIndex('uq_media_assets_r2_key').on(table.r2Key).where(sql`deleted_at IS NULL`),
    index('idx_media_assets_folder').on(table.folderId),
    index('idx_media_assets_mime_type').on(table.mimeType),
    index('idx_media_assets_created_at').on(table.createdAt),
    index('idx_media_assets_sha256').on(table.sha256),
    index('idx_media_assets_phash').on(table.phash),
    index('idx_media_assets_favorite').on(table.isFavorite),
    index('idx_media_assets_trashed').on(table.trashedAt),
    index('idx_media_assets_status').on(table.status),
  ],
);

export const mediaVariants = pgTable(
  'media_variants',
  {
    id: id(),
    assetId: uuid('asset_id').notNull().references(() => mediaAssets.id, { onDelete: 'cascade' }),
    variantType: varchar('variant_type', { length: 30 }).notNull(),
    r2Key: varchar('r2_key', { length: 800 }).notNull(),
    publicUrl: text('public_url').notNull(),
    mimeType: varchar('mime_type', { length: 100 }).notNull(),
    width: integer('width'),
    height: integer('height'),
    sizeBytes: integer('size_bytes').notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_media_variant_asset_type').on(table.assetId, table.variantType),
    index('idx_media_variants_asset').on(table.assetId),
  ],
);

export const mediaTags = pgTable(
  'media_tags',
  {
    id: id(),
    name: varchar('name', { length: 80 }).notNull(),
    slug: varchar('slug', { length: 120 }).notNull(),
    source: varchar('source', { length: 20 }).notNull().default('manual'),
    tagType: varchar('tag_type', { length: 30 }).notNull().default('general'),
    ...timestamps,
  },
  (table) => [uniqueIndex('uq_media_tags_slug').on(table.slug)],
);

export const mediaAssetTags = pgTable(
  'media_asset_tags',
  {
    id: id(),
    assetId: uuid('asset_id').notNull().references(() => mediaAssets.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id').notNull().references(() => mediaTags.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_media_asset_tag').on(table.assetId, table.tagId),
    index('idx_media_asset_tags_asset').on(table.assetId),
    index('idx_media_asset_tags_tag').on(table.tagId),
  ],
);

export const mediaCollections = pgTable(
  'media_collections',
  {
    id: id(),
    name: varchar('name', { length: 120 }).notNull(),
    slug: varchar('slug', { length: 150 }).notNull(),
    description: text('description'),
    coverAssetId: uuid('cover_asset_id').references(() => mediaAssets.id, { onDelete: 'set null' }),
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (table) => [uniqueIndex('uq_media_collections_slug').on(table.slug).where(sql`deleted_at IS NULL`)],
);

export const mediaCollectionAssets = pgTable(
  'media_collection_assets',
  {
    id: id(),
    collectionId: uuid('collection_id').notNull().references(() => mediaCollections.id, { onDelete: 'cascade' }),
    assetId: uuid('asset_id').notNull().references(() => mediaAssets.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (table) => [uniqueIndex('uq_media_collection_asset').on(table.collectionId, table.assetId)],
);

export const mediaAssetUsages = pgTable(
  'media_asset_usages',
  {
    id: id(),
    assetId: uuid('asset_id').notNull().references(() => mediaAssets.id, { onDelete: 'cascade' }),
    entityType: varchar('entity_type', { length: 60 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    field: varchar('field', { length: 60 }).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_media_asset_usage').on(table.assetId, table.entityType, table.entityId, table.field),
    index('idx_media_asset_usages_entity').on(table.entityType, table.entityId),
  ],
);

export const mediaAssetVersions = pgTable(
  'media_asset_versions',
  {
    id: id(),
    assetId: uuid('asset_id').notNull().references(() => mediaAssets.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    r2Key: varchar('r2_key', { length: 800 }).notNull(),
    publicUrl: text('public_url').notNull(),
    filename: varchar('filename', { length: 255 }).notNull(),
    mimeType: varchar('mime_type', { length: 100 }).notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    width: integer('width'),
    height: integer('height'),
    changeSummary: text('change_summary'),
    createdBy: uuid('created_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('uq_media_asset_version').on(table.assetId, table.versionNumber)],
);

export const mediaProcessingJobs = pgTable(
  'media_processing_jobs',
  {
    id: id(),
    assetId: uuid('asset_id').notNull().references(() => mediaAssets.id, { onDelete: 'cascade' }),
    jobType: varchar('job_type', { length: 40 }).notNull(),
    status: varchar('status', { length: 30 }).notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    result: jsonb('result').notNull().default({}),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('idx_media_processing_jobs_status').on(table.status, table.createdAt),
    index('idx_media_processing_jobs_asset').on(table.assetId),
  ],
);
