import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, Optional, forwardRef } from '@nestjs/common';
import { MediaRepository } from './media.repository';
import { AltApplyService } from '../ai/claude/alt-gallery/alt-apply.service';
import { MediaStorageService } from './media-storage.service';
import { MediaProcessingService } from './media-processing.service';
import { EntityChangeService } from '../audit/entity-change.service';
import { slugify } from '@repo/utils';
import type {
  MediaAssetItem,
  MediaCollectionItem,
  MediaDuplicateGroup,
  MediaFolderItem,
  MediaListFilter,
  MediaStorageAnalytics,
  MediaUsageItem,
  MediaVersionItem,
} from '@repo/types';

const R2_COST_PER_GB = 0.015;

@Injectable()
export class MediaDamService {
  constructor(
    private readonly repo: MediaRepository,
    private readonly storage: MediaStorageService,
    private readonly processing: MediaProcessingService,
    private readonly entityChange: EntityChangeService,
    @Optional() @Inject(forwardRef(() => AltApplyService)) private readonly altApply?: AltApplyService,
  ) {}

  async enrichAssets(rows: Awaited<ReturnType<MediaRepository['listAssets']>>): Promise<MediaAssetItem[]> {
    const ids = rows.map((r) => r.id);
    const [variants, tags, usages] = await Promise.all([
      this.repo.getVariantsForAssets(ids),
      this.repo.getTagsForAssets(ids),
      this.repo.getUsageCounts(ids),
    ]);

    const variantMap = new Map<string, Array<{ type: string; url: string; width: number | null; height: number | null }>>();
    for (const v of variants) {
      const list = variantMap.get(v.assetId) ?? [];
      list.push({ type: v.variantType, url: v.publicUrl, width: v.width, height: v.height });
      variantMap.set(v.assetId, list);
    }

    const tagMap = new Map<string, string[]>();
    for (const t of tags) {
      const list = tagMap.get(t.assetId) ?? [];
      list.push(t.tagName);
      tagMap.set(t.assetId, list);
    }

    const usageMap = new Map(usages.map((u) => [u.assetId, Number(u.usageCount)]));

    return rows.map((r) => ({
      id: r.id,
      folderId: r.folderId,
      filename: r.filename,
      originalFilename: r.originalFilename,
      url: r.url,
      mimeType: r.mimeType,
      sizeBytes: r.sizeBytes,
      width: r.width,
      height: r.height,
      durationMs: r.durationMs,
      altText: r.altText,
      caption: r.caption,
      blurHash: r.blurHash,
      isFavorite: r.isFavorite,
      assetType: r.assetType as MediaAssetItem['assetType'],
      status: r.status,
      tags: tagMap.get(r.id) ?? [],
      variants: variantMap.get(r.id) ?? [],
      usageCount: usageMap.get(r.id) ?? 0,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async list(filter: MediaListFilter) {
    const [rows, countResult] = await Promise.all([
      this.repo.listAssets(filter),
      this.repo.countAssets(filter),
    ]);
    const total = Number(countResult[0]?.total ?? 0);
    const items = await this.enrichAssets(rows);
    return { items, total, page: filter.page, limit: filter.limit };
  }

  async getAsset(id: string): Promise<MediaAssetItem> {
    const [asset] = await this.repo.findById(id, true);
    if (!asset) throw new NotFoundException('Asset not found');

    const [item] = await this.enrichAssets([{
      id: asset.id,
      folderId: asset.folderId,
      filename: asset.filename,
      originalFilename: asset.originalFilename,
      url: asset.publicUrl,
      mimeType: asset.mimeType,
      sizeBytes: asset.sizeBytes,
      width: asset.width,
      height: asset.height,
      durationMs: asset.durationMs,
      altText: asset.altText,
      caption: asset.caption,
      blurHash: asset.blurHash,
      isFavorite: asset.isFavorite,
      assetType: asset.assetType,
      status: asset.status,
      phash: asset.phash,
      createdAt: asset.createdAt,
      updatedAt: asset.updatedAt,
    }]);
    return item!;
  }

  async updateAsset(
    id: string,
    patch: { filename?: string; altText?: string; caption?: string; isFavorite?: boolean; folderId?: string | null },
    adminUserId?: string,
  ) {
    const [before] = await this.repo.findById(id, true);
    if (!before) throw new NotFoundException('Asset not found');
    // A hand-typed alt text used to change the row only: product pages kept the
    // old text until their cache expired. The alt-text write path also mirrors
    // legacy rows, revalidates every product using the asset, and audits it.
    let rest = patch;
    if (this.altApply && patch.altText !== undefined && patch.altText.trim() !== (before.altText ?? '').trim() && patch.altText.trim()) {
      const { altText, ...others } = patch;
      await this.altApply.applyApprovedAlt({ kind: 'asset', id }, altText, adminUserId, { source: 'media_library' });
      rest = others;
    }
    const [row] = await this.repo.update(id, { ...rest, updatedBy: adminUserId ?? null } as never);
    await this.entityChange.recordChange({
      entityType: 'media_asset',
      entityId: id,
      changeType: 'update',
      before: before as unknown as Record<string, unknown>,
      after: row as unknown as Record<string, unknown>,
      changedBy: adminUserId,
      action: 'media.asset.update',
      module: 'media',
    });
    return row;
  }

  async trashAsset(id: string, adminUserId?: string) {
    const usages = await this.repo.getUsages(id);
    if (usages.length) {
      throw new ConflictException('Asset is in use and cannot be deleted');
    }
    const [before] = await this.repo.findById(id);
    if (!before) throw new NotFoundException('Asset not found');
    const [row] = await this.repo.trash(id, adminUserId);
    await this.entityChange.recordChange({
      entityType: 'media_asset',
      entityId: id,
      changeType: 'delete',
      before: before as unknown as Record<string, unknown>,
      changedBy: adminUserId,
      action: 'media.asset.trash',
      module: 'media',
    });
    return row;
  }

  async bulkTrash(ids: string[], adminUserId?: string) {
    const results = [];
    for (const id of ids) {
      try {
        results.push(await this.trashAsset(id, adminUserId));
      } catch {
        results.push({ id, error: 'skipped' });
      }
    }
    return results;
  }

  async restoreAsset(id: string, adminUserId?: string) {
    const [row] = await this.repo.restore(id, adminUserId);
    if (!row) throw new NotFoundException('Asset not found');
    return row;
  }

  async bulkRestore(ids: string[], adminUserId?: string) {
    return this.repo.bulkRestore(ids, adminUserId);
  }

  async permanentDelete(id: string, adminUserId?: string) {
    const [asset] = await this.repo.findById(id, true);
    if (!asset) throw new NotFoundException('Asset not found');

    const variants = await this.repo.getVariants(id);
    await this.storage.deleteObject(asset.r2Key);
    for (const v of variants) await this.storage.deleteObject(v.r2Key);

    const [row] = await this.repo.permanentDelete(id, adminUserId);
    await this.entityChange.recordChange({
      entityType: 'media_asset',
      entityId: id,
      changeType: 'delete',
      before: asset as unknown as Record<string, unknown>,
      changedBy: adminUserId,
      action: 'media.asset.permanent_delete',
      module: 'media',
    });
    return row;
  }

  async moveAssets(ids: string[], folderId: string | null, adminUserId?: string) {
    return this.repo.bulkUpdate(ids, { folderId, updatedBy: adminUserId ?? null } as never);
  }

  async copyAsset(id: string, adminUserId?: string) {
    const [source] = await this.repo.findById(id);
    if (!source) throw new NotFoundException('Asset not found');

    const newKey = `uploads/${Date.now()}-copy-${source.filename}`;
    const buffer = await this.storage.downloadBuffer(source.r2Key);
    const uploaded = await this.storage.uploadBuffer(newKey, buffer, source.mimeType);

    const [row] = await this.repo.copyAssetRecord(source, {
      r2Key: newKey,
      publicUrl: uploaded.publicUrl,
      filename: `copy-${source.filename}`,
      createdBy: adminUserId ?? null,
      updatedBy: adminUserId ?? null,
      phash: source.phash,
      sha256: source.sha256,
    });

    if (source.assetType === 'image') {
      await this.processing.enqueueProcessing(row!.id);
    }
    return row;
  }

  async bulkTag(ids: string[], tags: string[], adminUserId?: string) {
    const results = [];
    for (const id of ids) {
      for (const tagName of tags) {
        const slug = slugify(tagName);
        const [tag] = await this.repo.findOrCreateTag(tagName, slug, 'manual', 'general');
        if (tag) await this.repo.attachTag(id, tag.id);
      }
      await this.repo.update(id, { updatedBy: adminUserId ?? null } as never);
      results.push({ id, tagged: tags.length });
    }
    return results;
  }

  async getVersions(assetId: string): Promise<MediaVersionItem[]> {
    const versions = await this.repo.getVersions(assetId);
    return versions.map((v) => ({
      id: v.id,
      versionNumber: v.versionNumber,
      filename: v.filename,
      url: v.publicUrl,
      sizeBytes: v.sizeBytes,
      changeSummary: v.changeSummary,
      createdBy: v.createdBy,
      createdAt: v.createdAt.toISOString(),
    }));
  }

  async restoreVersion(assetId: string, versionId: string, adminUserId?: string) {
    const [version] = await this.repo.findVersion(versionId);
    if (!version || version.assetId !== assetId) throw new NotFoundException('Version not found');

    const [asset] = await this.repo.findById(assetId, true);
    if (!asset) throw new NotFoundException('Asset not found');

    const versionRows = await this.repo.getLatestVersionNumber(assetId);
    const max = Number(versionRows[0]?.max ?? 0);
    await this.repo.createVersion({
      assetId,
      versionNumber: max + 1,
      r2Key: asset.r2Key,
      publicUrl: asset.publicUrl,
      filename: asset.filename,
      mimeType: asset.mimeType,
      sizeBytes: asset.sizeBytes,
      width: asset.width,
      height: asset.height,
      changeSummary: 'Snapshot before version restore',
      createdBy: adminUserId ?? null,
    });

    const [updated] = await this.repo.update(assetId, {
      r2Key: version.r2Key,
      publicUrl: version.publicUrl,
      filename: version.filename,
      mimeType: version.mimeType,
      sizeBytes: version.sizeBytes,
      width: version.width,
      height: version.height,
      updatedBy: adminUserId ?? null,
    } as never);

    return updated;
  }

  async getUsages(assetId: string): Promise<MediaUsageItem[]> {
    const usages = await this.repo.getUsages(assetId);
    return usages.map((u) => ({
      entityType: u.entityType,
      entityId: u.entityId,
      field: u.field,
    }));
  }

  async registerUsage(assetId: string, entityType: string, entityId: string, field: string) {
    return this.repo.createUsage({ assetId, entityType, entityId, field });
  }

  async getDuplicates(limit = 50): Promise<MediaDuplicateGroup[]> {
    const groups = await this.repo.findDuplicateGroups(limit);
    const result: MediaDuplicateGroup[] = [];
    for (const g of groups) {
      if (!g.phash) continue;
      const assets = await this.repo.findAssetsByPhash(g.phash);
      result.push({
        phash: g.phash,
        assets: assets.map((a) => ({
          id: a.id,
          filename: a.filename,
          url: a.url,
          createdAt: a.createdAt.toISOString(),
        })),
      });
    }
    return result;
  }

  async resolveDuplicates(action: 'keep_latest' | 'delete_older', phash: string, adminUserId?: string) {
    const assets = await this.repo.findAssetsByPhash(phash);
    if (assets.length < 2) throw new BadRequestException('No duplicate group found');

    const [keep, ...remove] = action === 'keep_latest' ? assets : [...assets].reverse();
    for (const asset of remove) {
      const usages = await this.repo.getUsages(asset.id);
      if (!usages.length) await this.trashAsset(asset.id, adminUserId);
    }
    return { kept: keep!.id, removed: remove.map((a) => a.id) };
  }

  async getStorageAnalytics(): Promise<MediaStorageAnalytics> {
    const [[stats], [unused], [trashed]] = await Promise.all([
      this.repo.getStorageAnalytics(),
      this.repo.getUnusedAssetCount(),
      this.repo.countAssets({ trashed: true }),
    ]);
    const totalBytes = Number(stats?.totalBytes ?? 0);
    return {
      totalAssets: Number(stats?.totalAssets ?? 0),
      totalBytes,
      imageCount: Number(stats?.imageCount ?? 0),
      videoCount: Number(stats?.videoCount ?? 0),
      documentCount: Number(stats?.documentCount ?? 0),
      unusedCount: Number(unused?.total ?? 0),
      trashedCount: Number(trashed?.total ?? 0),
      estimatedCostUsd: Math.round((totalBytes / (1024 ** 3)) * R2_COST_PER_GB * 100) / 100,
    };
  }

  // Folders
  async listFolders(parentId?: string | null): Promise<MediaFolderItem[]> {
    const folders = parentId !== undefined
      ? await this.repo.listFolders(parentId)
      : await this.repo.listAllFolders();

    const items: MediaFolderItem[] = [];
    for (const f of folders) {
      const [[assetCount], [childCount]] = await Promise.all([
        this.repo.countAssetsInFolder(f.id),
        f.parentId ? this.repo.countChildFolders(f.id) : Promise.resolve([{ total: 0 }]),
      ]);
      items.push({
        id: f.id,
        parentId: f.parentId,
        name: f.name,
        path: f.path,
        color: f.color,
        icon: f.icon,
        description: f.description,
        assetCount: Number(assetCount?.total ?? 0),
        childCount: Number(childCount?.total ?? 0),
      });
    }
    return items;
  }

  async createFolder(input: {
    name: string;
    parentId?: string | null;
    color?: string;
    icon?: string;
    description?: string;
  }, adminUserId?: string) {
    let path = `/${slugify(input.name)}`;
    if (input.parentId) {
      const [parent] = await this.repo.findFolderById(input.parentId);
      if (!parent) throw new NotFoundException('Parent folder not found');
      path = `${parent.path}/${slugify(input.name)}`;
    }
    const existing = await this.repo.findFolderByPath(path);
    if (existing.length) throw new ConflictException('Folder already exists');

    const [folder] = await this.repo.createFolder({
      name: input.name,
      parentId: input.parentId ?? null,
      path,
      color: input.color ?? null,
      icon: input.icon ?? null,
      description: input.description ?? null,
      createdBy: adminUserId ?? null,
      updatedBy: adminUserId ?? null,
    });
    return folder;
  }

  async updateFolder(id: string, patch: { name?: string; color?: string; icon?: string; description?: string }, adminUserId?: string) {
    const [folder] = await this.repo.findFolderById(id);
    if (!folder) throw new NotFoundException('Folder not found');
    const [row] = await this.repo.updateFolder(id, { ...patch, updatedBy: adminUserId ?? null } as never);
    return row;
  }

  async deleteFolder(id: string) {
    const [[assetCount], children] = await Promise.all([
      this.repo.countAssetsInFolder(id),
      this.repo.listFolders(id),
    ]);
    if (Number(assetCount?.total ?? 0) > 0 || children.length > 0) {
      throw new ConflictException('Folder is not empty');
    }
    const [row] = await this.repo.softDeleteFolder(id);
    return row;
  }

  // Collections
  async listCollections(q?: string): Promise<MediaCollectionItem[]> {
    const collections = await this.repo.listCollections(q);
    const items: MediaCollectionItem[] = [];
    for (const c of collections) {
      const [[count]] = await Promise.all([this.repo.countCollectionAssets(c.id)]);
      let coverUrl: string | null = null;
      if (c.coverAssetId) {
        const [asset] = await this.repo.findById(c.coverAssetId);
        coverUrl = asset?.publicUrl ?? null;
      }
      items.push({
        id: c.id,
        name: c.name,
        slug: c.slug,
        description: c.description,
        coverUrl,
        assetCount: Number(count?.total ?? 0),
      });
    }
    return items;
  }

  async createCollection(input: { name: string; description?: string }, adminUserId?: string) {
    const slug = slugify(input.name);
    const [row] = await this.repo.createCollection({
      name: input.name,
      slug,
      description: input.description ?? null,
      createdBy: adminUserId ?? null,
      updatedBy: adminUserId ?? null,
    });
    return row;
  }

  async updateCollection(id: string, patch: { name?: string; description?: string; coverAssetId?: string | null }, adminUserId?: string) {
    const updates: Record<string, unknown> = { ...patch, updatedBy: adminUserId ?? null };
    if (patch.name) updates.slug = slugify(patch.name);
    const [row] = await this.repo.updateCollection(id, updates as never);
    if (!row) throw new NotFoundException('Collection not found');
    return row;
  }

  async deleteCollection(id: string) {
    const [row] = await this.repo.softDeleteCollection(id);
    if (!row) throw new NotFoundException('Collection not found');
    return row;
  }

  async addToCollection(collectionId: string, assetIds: string[]) {
    const results = [];
    for (let i = 0; i < assetIds.length; i++) {
      const [row] = await this.repo.addToCollection(collectionId, assetIds[i]!, i);
      results.push(row);
    }
    return results;
  }

  async removeFromCollection(collectionId: string, assetId: string) {
    return this.repo.removeFromCollection(collectionId, assetId);
  }

  // Tags
  listTags(q?: string) {
    return this.repo.listTags(q);
  }

  async deleteTag(id: string) {
    return this.repo.deleteTag(id);
  }
}
