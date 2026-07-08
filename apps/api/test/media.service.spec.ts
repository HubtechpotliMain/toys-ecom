import { describe, expect, it } from 'vitest';
import { MediaStorageService } from '../src/modules/media/media-storage.service';
import { MediaProcessingService } from '../src/modules/media/media-processing.service';

describe('MediaStorageService', () => {
  const config = {
    r2: { accountId: '', accessKeyId: '', secretAccessKey: '', bucketName: 'test', publicUrl: '' },
    openai: { apiKey: '', model: 'gpt-4o-mini' },
    redisUrl: 'redis://localhost:6379',
  } as never;

  const storage = new MediaStorageService(config);

  it('resolves asset types from mime', () => {
    expect(storage.resolveAssetType('image/jpeg')).toBe('image');
    expect(storage.resolveAssetType('video/mp4')).toBe('video');
    expect(storage.resolveAssetType('application/pdf')).toBe('document');
  });

  it('rejects disallowed mime types', () => {
    expect(() => storage.validateUpload('application/x-msdownload', 1000)).toThrow('File type not allowed');
  });

  it('rejects oversized files', () => {
    expect(() => storage.validateUpload('image/jpeg', 60 * 1024 * 1024)).toThrow('maximum size');
  });
});

describe('MediaProcessingService hamming distance', () => {
  const processing = new MediaProcessingService(
    {} as never,
    {} as never,
    {
      registerWorker: () => null,
      addJob: async () => null,
      enabled: false,
    } as never,
  );

  it('returns 0 for identical hashes', () => {
    expect(processing.hammingDistance('abc', 'abc')).toBe(0);
  });

  it('returns infinity for different length hashes', () => {
    expect(processing.hammingDistance('abc', 'abcd')).toBe(Infinity);
  });
});
