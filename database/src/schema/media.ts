import { pgTable, varchar, text, integer, uuid, jsonb, uniqueIndex, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { id, timestamps, softDelete, auditColumns, metadataColumn } from './_shared';

export const mediaFolders = pgTable(
  'media_folders',
  {
    id: id(),
    parentId: uuid('parent_id'),
    name: varchar('name', { length: 120 }).notNull(),
    path: varchar('path', { length: 600 }).notNull(),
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
    phash: varchar('phash', { length: 32 }),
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
  ],
);

export const mediaTags = pgTable(
  'media_tags',
  {
    id: id(),
    name: varchar('name', { length: 80 }).notNull(),
    slug: varchar('slug', { length: 120 }).notNull(),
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

