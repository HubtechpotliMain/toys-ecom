import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
  sum,
} from 'drizzle-orm';
import {
  createDatabase,
  mediaAssetTags,
  mediaAssetUsages,
  mediaAssetVersions,
  mediaAssets,
  mediaCollectionAssets,
  mediaCollections,
  mediaFolders,
  mediaProcessingJobs,
  mediaTags,
  mediaVariants,
} from '@repo/database';
import type { MediaListFilter } from '@repo/types';
import { DRIZZLE } from '../../common/constants';

type AssetInsert = typeof mediaAssets.$inferInsert;
type FolderInsert = typeof mediaFolders.$inferInsert;

@Injectable()
export class MediaRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  createAsset(input: AssetInsert) {
    return this.db.insert(mediaAssets).values(input).returning();
  }

  createVersion(input: typeof mediaAssetVersions.$inferInsert) {
    return this.db.insert(mediaAssetVersions).values(input).returning();
  }

  createVariant(input: typeof mediaVariants.$inferInsert) {
    return this.db.insert(mediaVariants).values(input).returning();
  }

  updateVariant(id: string, patch: Partial<typeof mediaVariants.$inferInsert>) {
    return this.db.update(mediaVariants).set({ ...patch, updatedAt: new Date() }).where(eq(mediaVariants.id, id)).returning();
  }

  createProcessingJob(input: typeof mediaProcessingJobs.$inferInsert) {
    return this.db.insert(mediaProcessingJobs).values(input).returning();
  }

  updateProcessingJob(id: string, patch: Partial<typeof mediaProcessingJobs.$inferInsert>) {
    return this.db.update(mediaProcessingJobs).set({ ...patch, updatedAt: new Date() }).where(eq(mediaProcessingJobs.id, id)).returning();
  }

  findPendingJobs(limit = 10) {
    return this.db
      .select()
      .from(mediaProcessingJobs)
      .where(eq(mediaProcessingJobs.status, 'pending'))
      .orderBy(asc(mediaProcessingJobs.createdAt))
      .limit(limit);
  }

  listAssets(filter: MediaListFilter) {
    const conds = [isNull(mediaAssets.deletedAt)];
    if (filter.trashed) {
      conds.push(isNotNull(mediaAssets.trashedAt));
    } else {
      conds.push(isNull(mediaAssets.trashedAt));
    }
    if (filter.folderId) conds.push(eq(mediaAssets.folderId, filter.folderId));
    if (filter.mimeType) conds.push(sql`${mediaAssets.mimeType} ILIKE ${filter.mimeType}`);
    if (filter.assetType) conds.push(eq(mediaAssets.assetType, filter.assetType));
    if (filter.isFavorite !== undefined) conds.push(eq(mediaAssets.isFavorite, filter.isFavorite));
    if (filter.createdBy) conds.push(eq(mediaAssets.createdBy, filter.createdBy));
    if (filter.q) {
      conds.push(
        sql`(${mediaAssets.filename} ILIKE ${'%' + filter.q + '%'} OR ${mediaAssets.originalFilename} ILIKE ${'%' + filter.q + '%'} OR ${mediaAssets.altText} ILIKE ${'%' + filter.q + '%'} OR ${mediaAssets.caption} ILIKE ${'%' + filter.q + '%'})`,
      );
    }

    const sortCol =
      filter.sort === 'filename' ? mediaAssets.filename
      : filter.sort === 'size' ? mediaAssets.sizeBytes
      : mediaAssets.createdAt;
    const orderFn = filter.order === 'asc' ? asc : desc;
    const offset = (filter.page - 1) * filter.limit;

    let baseQuery = this.db
      .select({
        id: mediaAssets.id,
        folderId: mediaAssets.folderId,
        filename: mediaAssets.filename,
        originalFilename: mediaAssets.originalFilename,
        url: mediaAssets.publicUrl,
        mimeType: mediaAssets.mimeType,
        sizeBytes: mediaAssets.sizeBytes,
        width: mediaAssets.width,
        height: mediaAssets.height,
        durationMs: mediaAssets.durationMs,
        altText: mediaAssets.altText,
        caption: mediaAssets.caption,
        blurHash: mediaAssets.blurHash,
        isFavorite: mediaAssets.isFavorite,
        assetType: mediaAssets.assetType,
        status: mediaAssets.status,
        phash: mediaAssets.phash,
        createdAt: mediaAssets.createdAt,
        updatedAt: mediaAssets.updatedAt,
      })
      .from(mediaAssets)
      .where(and(...conds))
      .orderBy(orderFn(sortCol))
      .limit(filter.limit)
      .offset(offset);

    if (filter.collectionId) {
      baseQuery = baseQuery.innerJoin(
        mediaCollectionAssets,
        and(
          eq(mediaCollectionAssets.assetId, mediaAssets.id),
          eq(mediaCollectionAssets.collectionId, filter.collectionId),
        ),
      ) as typeof baseQuery;
    }

    if (filter.tag) {
      baseQuery = baseQuery
        .innerJoin(mediaAssetTags, eq(mediaAssetTags.assetId, mediaAssets.id))
        .innerJoin(mediaTags, and(eq(mediaTags.id, mediaAssetTags.tagId), sql`${mediaTags.slug} = ${filter.tag}`)) as typeof baseQuery;
    }

    return baseQuery;
  }

  countAssets(filter: Pick<MediaListFilter, 'q' | 'folderId' | 'trashed' | 'assetType' | 'isFavorite'>) {
    const conds = [isNull(mediaAssets.deletedAt)];
    if (filter.trashed) conds.push(isNotNull(mediaAssets.trashedAt));
    else conds.push(isNull(mediaAssets.trashedAt));
    if (filter.folderId) conds.push(eq(mediaAssets.folderId, filter.folderId));
    if (filter.assetType) conds.push(eq(mediaAssets.assetType, filter.assetType));
    if (filter.isFavorite !== undefined) conds.push(eq(mediaAssets.isFavorite, filter.isFavorite));
    if (filter.q) {
      // Must match listAssets exactly, or `total` under-reports and paged
      // clients (the media picker) stop before the last matching page.
      conds.push(
        sql`(${mediaAssets.filename} ILIKE ${'%' + filter.q + '%'} OR ${mediaAssets.originalFilename} ILIKE ${'%' + filter.q + '%'} OR ${mediaAssets.altText} ILIKE ${'%' + filter.q + '%'} OR ${mediaAssets.caption} ILIKE ${'%' + filter.q + '%'})`,
      );
    }
    return this.db.select({ total: count() }).from(mediaAssets).where(and(...conds));
  }

  findById(id: string, includeTrashed = false) {
    const conds = [eq(mediaAssets.id, id), isNull(mediaAssets.deletedAt)];
    if (!includeTrashed) conds.push(isNull(mediaAssets.trashedAt));
    return this.db.select().from(mediaAssets).where(and(...conds)).limit(1);
  }

  findByIds(ids: string[]) {
    if (!ids.length) return Promise.resolve([]);
    return this.db.select().from(mediaAssets).where(and(inArray(mediaAssets.id, ids), isNull(mediaAssets.deletedAt)));
  }

  findByPhash(phash: string, excludeId?: string) {
    const conds = [eq(mediaAssets.phash, phash), isNull(mediaAssets.deletedAt), isNull(mediaAssets.trashedAt)];
    if (excludeId) conds.push(sql`${mediaAssets.id} != ${excludeId}`);
    return this.db.select().from(mediaAssets).where(and(...conds));
  }

  findBySha256(sha256: string) {
    return this.db
      .select()
      .from(mediaAssets)
      .where(and(eq(mediaAssets.sha256, sha256), isNull(mediaAssets.deletedAt), isNull(mediaAssets.trashedAt)));
  }

  findDuplicateGroups(limit = 50) {
    return this.db
      .select({
        phash: mediaAssets.phash,
        assetCount: count(),
      })
      .from(mediaAssets)
      .where(and(isNotNull(mediaAssets.phash), isNull(mediaAssets.deletedAt), isNull(mediaAssets.trashedAt)))
      .groupBy(mediaAssets.phash)
      .having(sql`count(*) > 1`)
      .orderBy(desc(sql`count(*)`))
      .limit(limit);
  }

  findAssetsByPhash(phash: string) {
    return this.db
      .select({
        id: mediaAssets.id,
        filename: mediaAssets.filename,
        url: mediaAssets.publicUrl,
        createdAt: mediaAssets.createdAt,
      })
      .from(mediaAssets)
      .where(and(eq(mediaAssets.phash, phash), isNull(mediaAssets.deletedAt), isNull(mediaAssets.trashedAt)))
      .orderBy(desc(mediaAssets.createdAt));
  }

  update(id: string, patch: Partial<AssetInsert>) {
    return this.db.update(mediaAssets).set({ ...patch, updatedAt: new Date() }).where(eq(mediaAssets.id, id)).returning();
  }

  bulkUpdate(ids: string[], patch: Partial<AssetInsert>) {
    if (!ids.length) return Promise.resolve([]);
    return this.db.update(mediaAssets).set({ ...patch, updatedAt: new Date() }).where(inArray(mediaAssets.id, ids)).returning();
  }

  trash(id: string, deletedBy?: string) {
    return this.db
      .update(mediaAssets)
      .set({ trashedAt: new Date(), updatedBy: deletedBy ?? null, updatedAt: new Date(), status: 'trashed' } as never)
      .where(eq(mediaAssets.id, id))
      .returning();
  }

  bulkTrash(ids: string[], deletedBy?: string) {
    if (!ids.length) return Promise.resolve([]);
    return this.db
      .update(mediaAssets)
      .set({ trashedAt: new Date(), updatedBy: deletedBy ?? null, updatedAt: new Date(), status: 'trashed' } as never)
      .where(inArray(mediaAssets.id, ids))
      .returning();
  }

  restore(id: string, updatedBy?: string) {
    return this.db
      .update(mediaAssets)
      .set({ trashedAt: null, updatedBy: updatedBy ?? null, updatedAt: new Date(), status: 'active' } as never)
      .where(eq(mediaAssets.id, id))
      .returning();
  }

  bulkRestore(ids: string[], updatedBy?: string) {
    if (!ids.length) return Promise.resolve([]);
    return this.db
      .update(mediaAssets)
      .set({ trashedAt: null, updatedBy: updatedBy ?? null, updatedAt: new Date(), status: 'active' } as never)
      .where(inArray(mediaAssets.id, ids))
      .returning();
  }

  permanentDelete(id: string, deletedBy?: string) {
    return this.db
      .update(mediaAssets)
      .set({ deletedAt: new Date(), deletedBy: deletedBy ?? null, updatedAt: new Date(), status: 'deleted' } as never)
      .where(eq(mediaAssets.id, id))
      .returning();
  }

  getVariants(assetId: string) {
    return this.db.select().from(mediaVariants).where(eq(mediaVariants.assetId, assetId));
  }

  getVariantsForAssets(assetIds: string[]) {
    if (!assetIds.length) return Promise.resolve([]);
    return this.db.select().from(mediaVariants).where(inArray(mediaVariants.assetId, assetIds));
  }

  getTagsForAssets(assetIds: string[]) {
    if (!assetIds.length) return Promise.resolve([]);
    return this.db
      .select({ assetId: mediaAssetTags.assetId, tagName: mediaTags.name, tagSlug: mediaTags.slug })
      .from(mediaAssetTags)
      .innerJoin(mediaTags, eq(mediaTags.id, mediaAssetTags.tagId))
      .where(inArray(mediaAssetTags.assetId, assetIds));
  }

  getUsageCounts(assetIds: string[]) {
    if (!assetIds.length) return Promise.resolve([]);
    return this.db
      .select({ assetId: mediaAssetUsages.assetId, usageCount: count() })
      .from(mediaAssetUsages)
      .where(inArray(mediaAssetUsages.assetId, assetIds))
      .groupBy(mediaAssetUsages.assetId);
  }

  getUsages(assetId: string) {
    return this.db.select().from(mediaAssetUsages).where(eq(mediaAssetUsages.assetId, assetId));
  }

  createUsage(input: typeof mediaAssetUsages.$inferInsert) {
    return this.db.insert(mediaAssetUsages).values(input).onConflictDoNothing().returning();
  }

  deleteUsage(assetId: string, entityType: string, entityId: string, field: string) {
    return this.db
      .delete(mediaAssetUsages)
      .where(
        and(
          eq(mediaAssetUsages.assetId, assetId),
          eq(mediaAssetUsages.entityType, entityType),
          eq(mediaAssetUsages.entityId, entityId),
          eq(mediaAssetUsages.field, field),
        ),
      );
  }

  getVersions(assetId: string) {
    return this.db
      .select()
      .from(mediaAssetVersions)
      .where(eq(mediaAssetVersions.assetId, assetId))
      .orderBy(desc(mediaAssetVersions.versionNumber));
  }

  getLatestVersionNumber(assetId: string) {
    return this.db
      .select({ max: sql<number>`coalesce(max(${mediaAssetVersions.versionNumber}), 0)` })
      .from(mediaAssetVersions)
      .where(eq(mediaAssetVersions.assetId, assetId));
  }

  findVersion(id: string) {
    return this.db.select().from(mediaAssetVersions).where(eq(mediaAssetVersions.id, id)).limit(1);
  }

  // Folders
  createFolder(input: FolderInsert) {
    return this.db.insert(mediaFolders).values(input).returning();
  }

  listFolders(parentId?: string | null) {
    const conds = [isNull(mediaFolders.deletedAt)];
    if (parentId === null || parentId === undefined) {
      conds.push(isNull(mediaFolders.parentId));
    } else {
      conds.push(eq(mediaFolders.parentId, parentId));
    }
    return this.db.select().from(mediaFolders).where(and(...conds)).orderBy(asc(mediaFolders.name));
  }

  listAllFolders() {
    return this.db.select().from(mediaFolders).where(isNull(mediaFolders.deletedAt)).orderBy(asc(mediaFolders.path));
  }

  findFolderById(id: string) {
    return this.db.select().from(mediaFolders).where(and(eq(mediaFolders.id, id), isNull(mediaFolders.deletedAt))).limit(1);
  }

  findFolderByPath(path: string) {
    return this.db.select().from(mediaFolders).where(and(eq(mediaFolders.path, path), isNull(mediaFolders.deletedAt))).limit(1);
  }

  updateFolder(id: string, patch: Partial<FolderInsert>) {
    return this.db.update(mediaFolders).set({ ...patch, updatedAt: new Date() }).where(eq(mediaFolders.id, id)).returning();
  }

  softDeleteFolder(id: string) {
    return this.db.update(mediaFolders).set({ deletedAt: new Date(), updatedAt: new Date() }).where(eq(mediaFolders.id, id)).returning();
  }

  countAssetsInFolder(folderId: string) {
    return this.db
      .select({ total: count() })
      .from(mediaAssets)
      .where(and(eq(mediaAssets.folderId, folderId), isNull(mediaAssets.deletedAt), isNull(mediaAssets.trashedAt)));
  }

  countChildFolders(parentId: string) {
    return this.db
      .select({ total: count() })
      .from(mediaFolders)
      .where(and(eq(mediaFolders.parentId, parentId), isNull(mediaFolders.deletedAt)));
  }

  // Tags
  findOrCreateTag(name: string, slug: string, source = 'manual', tagType = 'general') {
    return this.db
      .insert(mediaTags)
      .values({ name, slug, source, tagType })
      .onConflictDoUpdate({ target: mediaTags.slug, set: { name } })
      .returning();
  }

  listTags(q?: string) {
    if (q) {
      return this.db
        .select()
        .from(mediaTags)
        .where(or(sql`${mediaTags.name} ILIKE ${'%' + q + '%'}`, sql`${mediaTags.slug} ILIKE ${'%' + q + '%'}`))
        .orderBy(asc(mediaTags.name))
        .limit(100);
    }
    return this.db.select().from(mediaTags).orderBy(asc(mediaTags.name)).limit(200);
  }

  attachTag(assetId: string, tagId: string) {
    return this.db.insert(mediaAssetTags).values({ assetId, tagId }).onConflictDoNothing().returning();
  }

  detachTag(assetId: string, tagId: string) {
    return this.db.delete(mediaAssetTags).where(and(eq(mediaAssetTags.assetId, assetId), eq(mediaAssetTags.tagId, tagId)));
  }

  detachAllTags(assetId: string) {
    return this.db.delete(mediaAssetTags).where(eq(mediaAssetTags.assetId, assetId));
  }

  deleteTag(id: string) {
    return this.db.delete(mediaTags).where(eq(mediaTags.id, id));
  }

  // Collections
  createCollection(input: typeof mediaCollections.$inferInsert) {
    return this.db.insert(mediaCollections).values(input).returning();
  }

  listCollections(q?: string) {
    const conds = [isNull(mediaCollections.deletedAt)];
    if (q) conds.push(sql`${mediaCollections.name} ILIKE ${'%' + q + '%'}`);
    return this.db.select().from(mediaCollections).where(and(...conds)).orderBy(desc(mediaCollections.createdAt));
  }

  findCollectionById(id: string) {
    return this.db.select().from(mediaCollections).where(and(eq(mediaCollections.id, id), isNull(mediaCollections.deletedAt))).limit(1);
  }

  updateCollection(id: string, patch: Partial<typeof mediaCollections.$inferInsert>) {
    return this.db.update(mediaCollections).set({ ...patch, updatedAt: new Date() }).where(eq(mediaCollections.id, id)).returning();
  }

  softDeleteCollection(id: string) {
    return this.db.update(mediaCollections).set({ deletedAt: new Date(), updatedAt: new Date() }).where(eq(mediaCollections.id, id)).returning();
  }

  addToCollection(collectionId: string, assetId: string, sortOrder = 0) {
    return this.db
      .insert(mediaCollectionAssets)
      .values({ collectionId, assetId, sortOrder })
      .onConflictDoNothing()
      .returning();
  }

  removeFromCollection(collectionId: string, assetId: string) {
    return this.db
      .delete(mediaCollectionAssets)
      .where(and(eq(mediaCollectionAssets.collectionId, collectionId), eq(mediaCollectionAssets.assetId, assetId)));
  }

  countCollectionAssets(collectionId: string) {
    return this.db.select({ total: count() }).from(mediaCollectionAssets).where(eq(mediaCollectionAssets.collectionId, collectionId));
  }

  // Analytics
  getStorageAnalytics() {
    return this.db
      .select({
        totalAssets: count(),
        totalBytes: sum(mediaAssets.sizeBytes),
        imageCount: sql<number>`count(*) filter (where ${mediaAssets.assetType} = 'image')`,
        videoCount: sql<number>`count(*) filter (where ${mediaAssets.assetType} = 'video')`,
        documentCount: sql<number>`count(*) filter (where ${mediaAssets.assetType} = 'document')`,
        trashedCount: sql<number>`count(*) filter (where ${mediaAssets.trashedAt} is not null)`,
      })
      .from(mediaAssets)
      .where(isNull(mediaAssets.deletedAt));
  }

  getUnusedAssetCount() {
    return this.db
      .select({ total: count() })
      .from(mediaAssets)
      .leftJoin(mediaAssetUsages, eq(mediaAssetUsages.assetId, mediaAssets.id))
      .where(and(isNull(mediaAssets.deletedAt), isNull(mediaAssets.trashedAt), isNull(mediaAssetUsages.id)));
  }

  copyAssetRecord(source: typeof mediaAssets.$inferSelect, overrides: Partial<AssetInsert>) {
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = source;
    return this.createAsset({ ...rest, ...overrides } as AssetInsert);
  }
}
