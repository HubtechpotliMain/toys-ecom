import { describe, expect, it, vi } from 'vitest';
import { MediaService } from '../src/modules/media/media.service';

/**
 * Regression test for "Upload succeeded but no asset URL was returned".
 *
 * The asset really was in R2 and in the database — the upload response simply
 * was not the shape the admin reads. `commitUpload` returned the raw
 * `media_assets` row, whose column is `publicUrl`, while every read path
 * (GET /media, GET /media/:id) maps that column to `url` through
 * `enrichAssets`. The media picker requires `url`, found none, and rejected
 * its own success, so an uploaded cover image could never be selected.
 *
 * The contract asserted here is: an upload answers with the same object a
 * subsequent read of that asset would.
 */

const ASSET_ID = 'b2c3d4e5-0000-4000-8000-000000000002';
const PUBLIC_URL = 'https://cdn.khilonajunction.com/uploads/1700000000000-toy.png';

/** What GET /media and GET /media/:id return — the canonical shape. */
function canonicalItem() {
  return {
    id: ASSET_ID,
    folderId: null,
    filename: 'toy.png',
    originalFilename: 'toy.png',
    url: PUBLIC_URL,
    mimeType: 'image/png',
    sizeBytes: 2048,
    width: 1000,
    height: 1000,
    altText: null,
    assetType: 'image',
    status: 'active',
    variants: [],
  };
}

function buildService() {
  /** The raw DB row — note `publicUrl`, and no `url` anywhere. */
  const row = {
    id: ASSET_ID,
    publicUrl: PUBLIC_URL,
    r2Key: 'uploads/1700000000000-toy.png',
    filename: 'toy.png',
    mimeType: 'image/png',
    sizeBytes: 2048,
    status: 'active',
  };

  const repo = {
    createAsset: vi.fn(async () => [row]),
    createVersion: vi.fn(async () => undefined),
    findBySha256: vi.fn(async () => []),
    update: vi.fn(async () => [row]),
  };
  const storage = {
    isConfigured: true,
    headObject: vi.fn(async () => ({ ContentLength: 2048, ContentType: 'image/png', ETag: '"abc"' })),
    resolveAssetType: vi.fn(() => 'image'),
    validateUpload: vi.fn(async () => true),
    validateMagicBytes: vi.fn(() => undefined),
    uploadBuffer: vi.fn(async (key: string) => ({ key, publicUrl: PUBLIC_URL, sizeBytes: 2048 })),
  };
  const processing = { enqueueProcessing: vi.fn(async () => undefined) };
  const dam = { getAsset: vi.fn(async () => canonicalItem()) };
  const entityChange = { recordChange: vi.fn(async () => undefined) };

  const svc = new MediaService(
    repo as never,
    storage as never,
    processing as never,
    dam as never,
    {} as never,
    entityChange as never,
  );
  return { svc, repo, storage, dam, row };
}

const commitInput = {
  key: 'uploads/1700000000000-toy.png',
  publicUrl: PUBLIC_URL,
  filename: 'toy.png',
  contentType: 'image/png',
  size: 2048,
};

describe('commitUpload response contract', () => {
  it('returns a usable asset id and url, not the raw database row', async () => {
    const { svc } = buildService();
    const result = (await svc.commitUpload(commitInput)) as Record<string, unknown>;

    // Exactly what the media picker requires before it will select an asset.
    expect(result['id']).toBe(ASSET_ID);
    expect(result['url']).toBe(PUBLIC_URL);
  });

  it('returns the same object a later read of that asset would', async () => {
    const { svc, dam } = buildService();
    const result = await svc.commitUpload(commitInput);

    expect(dam.getAsset).toHaveBeenCalledWith(ASSET_ID);
    expect(result).toEqual(canonicalItem());
  });

  it('the raw row it used to return would have failed the picker', () => {
    const { row } = buildService();
    // Documents the defect: this is what the endpoint answered with before.
    expect((row as Record<string, unknown>)['url']).toBeUndefined();
    expect(row.publicUrl).toBe(PUBLIC_URL);
  });
});

describe('uploadViaApi response contract', () => {
  it('multipart upload also returns id and url', async () => {
    const { svc } = buildService();
    const result = (await svc.uploadViaApi({
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
      filename: 'toy.png',
      contentType: 'image/png',
    })) as Record<string, unknown>;

    expect(result['id']).toBe(ASSET_ID);
    expect(result['url']).toBe(PUBLIC_URL);
  });

  it('still records the asset and its first version', async () => {
    const { svc, repo } = buildService();
    await svc.uploadViaApi({
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
      filename: 'toy.png',
      contentType: 'image/png',
    });
    expect(repo.createAsset).toHaveBeenCalledTimes(1);
    expect(repo.createVersion).toHaveBeenCalledTimes(1);
  });

  it('a storage failure is a 4xx with a real reason, and writes no asset row', async () => {
    const { svc, repo, storage } = buildService();
    storage.uploadBuffer.mockRejectedValueOnce(new Error('R2 refused the object'));

    const err = await svc
      .uploadViaApi({
        buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
        filename: 'toy.png',
        contentType: 'image/png',
      })
      .catch((e: unknown) => e);

    expect((err as { status?: number }).status).toBe(400);
    expect(String((err as Error).message)).toContain('R2 refused the object');
    // No orphaned database record for an object that never landed.
    expect(repo.createAsset).not.toHaveBeenCalled();
  });

  it('refuses to report success when the object is not actually in storage', async () => {
    const { svc, repo, storage } = buildService();
    storage.headObject.mockResolvedValueOnce(null as never);

    const err = await svc.commitUpload(commitInput).catch((e: unknown) => e);
    expect((err as { status?: number }).status).toBe(404);
    expect(repo.createAsset).not.toHaveBeenCalled();
  });
});
