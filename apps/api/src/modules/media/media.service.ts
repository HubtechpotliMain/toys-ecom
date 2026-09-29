import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { mediaListFilterSchema } from '@repo/types';
import { MediaRepository } from './media.repository';
import { MediaStorageService } from './media-storage.service';
import { MediaProcessingService } from './media-processing.service';
import { MediaDamService } from './media-dam.service';
import { MediaAiService } from './media-ai.service';
import { EntityChangeService } from '../audit/entity-change.service';
import { FileSecurityService } from '../security/engines/file-security.service';

@Injectable()
export class MediaService {
  constructor(
    private readonly repo: MediaRepository,
    private readonly storage: MediaStorageService,
    private readonly processing: MediaProcessingService,
    private readonly dam: MediaDamService,
    private readonly ai: MediaAiService,
    private readonly entityChange: EntityChangeService,
    @Optional() private readonly fileSecurity?: FileSecurityService,
  ) {}

  async validateUpload(contentType: string, size: number, actorId?: string) {
    try {
      if (this.fileSecurity) {
        await this.fileSecurity.validateUpload({
          mimeType: contentType,
          sizeBytes: size,
          actorId,
        });
        return true;
      }
      return this.storage.validateUpload(contentType, size);
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      const detail = err instanceof Error ? err.message : 'Upload validation failed';
      throw new BadRequestException(detail);
    }
  }

  async getPresignedUrl(filename: string, contentType: string, size: number, prefix?: string) {
    await this.validateUpload(contentType, size);
    try {
      return await this.storage.getPresignedUploadUrl(filename, contentType, size, prefix);
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      const detail = err instanceof Error ? err.message : 'Unknown storage error';
      throw new BadRequestException(`Media storage presign failed: ${detail}`);
    }
  }

  async commitUpload(input: {
    key: string;
    publicUrl: string;
    filename: string;
    contentType: string;
    size: number;
    originalFilename?: string;
    sha256?: string;
    folderId?: string | null;
    createdBy?: string;
  }) {
    try {
      await this.validateUpload(input.contentType, input.size, input.createdBy);
      if (!this.storage.isConfigured) throw new BadRequestException('R2 storage is not configured on the API. Set R2_* env vars on Railway.');

      const head = await this.storage.headObject(input.key).catch(() => null);
      if (!head) throw new NotFoundException('Uploaded object not found in storage');

      const sizeBytes = Number(head.ContentLength ?? input.size);
      const mimeType = String(head.ContentType ?? input.contentType);
      const etag = head.ETag ? String(head.ETag).replaceAll('"', '') : null;
      const assetType = this.storage.resolveAssetType(mimeType);

      const [row] = await this.repo.createAsset({
        folderId: input.folderId ?? null,
        r2Key: input.key,
        publicUrl: input.publicUrl,
        filename: input.filename,
        originalFilename: input.originalFilename ?? null,
        mimeType,
        sizeBytes,
        etag,
        sha256: input.sha256 ?? null,
        assetType,
        status: 'active',
        createdBy: input.createdBy ?? null,
        updatedBy: input.createdBy ?? null,
        metadata: {},
      } as never);

      await this.repo.createVersion({
        assetId: row!.id,
        versionNumber: 1,
        r2Key: input.key,
        publicUrl: input.publicUrl,
        filename: input.filename,
        mimeType,
        sizeBytes,
        changeSummary: 'Initial upload',
        createdBy: input.createdBy ?? null,
      });

      if (input.sha256) {
        const dupes = await this.repo.findBySha256(input.sha256);
        if (dupes.length > 1) {
          await this.repo.update(row!.id, { metadata: { duplicateSha256: true } } as never);
        }
      }

      if (assetType === 'image') {
        void this.processing.enqueueProcessing(row!.id).catch(() => undefined);
      }

      try {
        await this.entityChange.recordChange({
          entityType: 'media_asset',
          entityId: row!.id,
          changeType: 'create',
          after: row as unknown as Record<string, unknown>,
          changedBy: input.createdBy,
          action: 'media.asset.upload',
          module: 'media',
        });
      } catch {
        // Audit must not block upload success.
      }

      // Return the canonical MediaAssetItem, not the raw `media_assets` row.
      //
      // The row exposes the column name `publicUrl`; every read path
      // (GET /media, GET /media/:id) maps that to `url` through enrichAssets,
      // and that mapped shape is what the whole admin consumes. Returning the
      // raw row here meant a successful upload answered with an object that
      // had no `url` at all, so the media picker rejected its own success with
      // "Upload succeeded but no asset URL was returned" — the asset was in R2
      // and in the database, and simply could not be selected. Going through
      // getAsset also means an upload and a subsequent list return identical
      // objects, variants and all.
      return this.dam.getAsset(row!.id);
    } catch (err) {
      if (err instanceof BadRequestException || err instanceof NotFoundException) throw err;
      const detail = err instanceof Error ? err.message : 'Media commit failed';
      throw new BadRequestException(`Media commit failed: ${detail}`);
    }
  }

  /** Browser→R2 uploads often fail (CORS). Prefer API-proxied upload for Admin. */
  async uploadViaApi(input: {
    buffer: Buffer;
    filename: string;
    contentType: string;
    folderId?: string | null;
    sha256?: string;
    createdBy?: string;
  }) {
    await this.validateUpload(input.contentType, input.buffer.length, input.createdBy);
    this.storage.validateMagicBytes(input.buffer, input.contentType);
    if (!this.storage.isConfigured) {
      throw new BadRequestException(
        'R2 storage is not configured on the API. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, and R2_PUBLIC_URL on Railway.',
      );
    }

    const key = `uploads/${Date.now()}-${input.filename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    let uploaded: { key: string; publicUrl: string; sizeBytes: number };
    try {
      uploaded = await this.storage.uploadBuffer(key, input.buffer, input.contentType);
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Unknown storage error';
      throw new BadRequestException(`Media storage upload failed: ${detail}`);
    }
    return this.commitUpload({
      key: uploaded.key,
      publicUrl: uploaded.publicUrl,
      filename: input.filename,
      originalFilename: input.filename,
      contentType: input.contentType,
      size: uploaded.sizeBytes,
      folderId: input.folderId ?? null,
      sha256: input.sha256,
      createdBy: input.createdBy,
    });
  }

  list(raw: Record<string, unknown>) {
    const filter = mediaListFilterSchema.parse(raw);
    return this.dam.list(filter);
  }

  getAsset(id: string) {
    return this.dam.getAsset(id);
  }

  rename(id: string, filename: string, updatedBy?: string) {
    return this.dam.updateAsset(id, { filename }, updatedBy);
  }

  updateAsset(id: string, patch: Parameters<MediaDamService['updateAsset']>[1], adminUserId?: string) {
    return this.dam.updateAsset(id, patch, adminUserId);
  }

  trashAsset(id: string, adminUserId?: string) {
    return this.dam.trashAsset(id, adminUserId);
  }

  bulkTrash(ids: string[], adminUserId?: string) {
    return this.dam.bulkTrash(ids, adminUserId);
  }

  restoreAsset(id: string, adminUserId?: string) {
    return this.dam.restoreAsset(id, adminUserId);
  }

  bulkRestore(ids: string[], adminUserId?: string) {
    return this.dam.bulkRestore(ids, adminUserId);
  }

  permanentDelete(id: string, adminUserId?: string) {
    return this.dam.permanentDelete(id, adminUserId);
  }

  moveAssets(ids: string[], folderId: string | null, adminUserId?: string) {
    return this.dam.moveAssets(ids, folderId, adminUserId);
  }

  copyAsset(id: string, adminUserId?: string) {
    return this.dam.copyAsset(id, adminUserId);
  }

  bulkTag(ids: string[], tags: string[], adminUserId?: string) {
    return this.dam.bulkTag(ids, tags, adminUserId);
  }

  getVersions(assetId: string) {
    return this.dam.getVersions(assetId);
  }

  restoreVersion(assetId: string, versionId: string, adminUserId?: string) {
    return this.dam.restoreVersion(assetId, versionId, adminUserId);
  }

  getUsages(assetId: string) {
    return this.dam.getUsages(assetId);
  }

  registerUsage(assetId: string, entityType: string, entityId: string, field: string) {
    return this.dam.registerUsage(assetId, entityType, entityId, field);
  }

  getDuplicates(limit?: number) {
    return this.dam.getDuplicates(limit);
  }

  resolveDuplicates(action: 'keep_latest' | 'delete_older', phash: string, adminUserId?: string) {
    return this.dam.resolveDuplicates(action, phash, adminUserId);
  }

  getStorageAnalytics() {
    return this.dam.getStorageAnalytics();
  }

  listFolders(parentId?: string | null) {
    return this.dam.listFolders(parentId);
  }

  createFolder(input: Parameters<MediaDamService['createFolder']>[0], adminUserId?: string) {
    return this.dam.createFolder(input, adminUserId);
  }

  updateFolder(id: string, patch: Parameters<MediaDamService['updateFolder']>[1], adminUserId?: string) {
    return this.dam.updateFolder(id, patch, adminUserId);
  }

  deleteFolder(id: string) {
    return this.dam.deleteFolder(id);
  }

  listCollections(q?: string) {
    return this.dam.listCollections(q);
  }

  createCollection(input: Parameters<MediaDamService['createCollection']>[0], adminUserId?: string) {
    return this.dam.createCollection(input, adminUserId);
  }

  updateCollection(id: string, patch: Parameters<MediaDamService['updateCollection']>[1], adminUserId?: string) {
    return this.dam.updateCollection(id, patch, adminUserId);
  }

  deleteCollection(id: string) {
    return this.dam.deleteCollection(id);
  }

  addToCollection(collectionId: string, assetIds: string[]) {
    return this.dam.addToCollection(collectionId, assetIds);
  }

  removeFromCollection(collectionId: string, assetId: string) {
    return this.dam.removeFromCollection(collectionId, assetId);
  }

  listTags(q?: string) {
    return this.dam.listTags(q);
  }

  deleteTag(id: string) {
    return this.dam.deleteTag(id);
  }

  generateAiSuggestions(assetId: string, fields: Array<'alt_text' | 'caption' | 'seo_filename' | 'tags' | 'accessibility_description'>) {
    return this.ai.generateSuggestions(assetId, fields);
  }

  applyAiSuggestions(assetId: string, suggestion: Parameters<MediaAiService['applySuggestions']>[1], adminUserId: string) {
    return this.ai.applySuggestions(assetId, suggestion, adminUserId);
  }

  async deleteAsset(id: string, deletedBy?: string) {
    return this.trashAsset(id, deletedBy);
  }

  getSignedUrl(key: string) {
    return this.storage.getSignedDownloadUrl(key);
  }
}
