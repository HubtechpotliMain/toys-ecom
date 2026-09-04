import { Injectable, Logger } from '@nestjs/common';
import sharp from 'sharp';
import imghash from 'imghash';
import { MediaRepository } from './media.repository';
import { MediaStorageService } from './media-storage.service';
import { QueueService } from '../../queue/queue.module';
import { QUEUE_NAMES } from '../../common/constants';
import { generateSecureToken } from '@repo/utils';

const INLINE_FALLBACK_CONCURRENCY = 2;

const VARIANT_SIZES: Array<{ type: string; width: number; format?: 'webp' | 'avif' }> = [
  { type: 'thumbnail', width: 150 },
  { type: 'small', width: 320 },
  { type: 'medium', width: 640 },
  { type: 'large', width: 1280 },
  { type: 'webp', width: 1280, format: 'webp' },
  { type: 'avif', width: 1280, format: 'avif' },
];

@Injectable()
export class MediaProcessingService {
  /** Cap on concurrent inline (Redis-down) image processing across this process. */
  private static inlineInFlight = 0;
  private static inlineQueue: Promise<unknown> = Promise.resolve();

  private readonly logger = new Logger(MediaProcessingService.name);

  constructor(
    private readonly repo: MediaRepository,
    private readonly storage: MediaStorageService,
    private readonly queue: QueueService,
  ) {
    this.queue.registerWorker<{ assetId: string; jobId: string }>(
      QUEUE_NAMES.MEDIA_PROCESS,
      async (job) => this.processAsset(job.data.assetId, job.data.jobId),
      2,
    );
  }

  async enqueueProcessing(assetId: string) {
    const [job] = await this.repo.createProcessingJob({
      assetId,
      jobType: 'image_variants',
      status: 'pending',
    });
    const queued = await this.queue.addJob(QUEUE_NAMES.MEDIA_PROCESS, 'process', {
      assetId,
      jobId: job!.id,
    });
    if (!queued) {
      // Redis is unavailable, so there is no worker to hand this to. Processing
      // one image is ~8 sharp encodes including AVIF, which is seconds of pegged
      // CPU on the same event loop that serves customer requests — a bulk upload
      // of 50 files would stall the whole instance. Run it inline (better than
      // losing the variants) but never more than a couple at a time.
      this.logger.warn(
        `MEDIA_PROCESS enqueue failed for asset ${assetId} — processing inline with bounded concurrency`,
      );
      void this.runInline(assetId, job!.id);
    }
    return job;
  }

  /** Serialises inline fallback work so a burst cannot starve the event loop. */
  private async runInline(assetId: string, jobId: string) {
    while (MediaProcessingService.inlineInFlight >= INLINE_FALLBACK_CONCURRENCY) {
      await MediaProcessingService.inlineQueue;
    }
    MediaProcessingService.inlineInFlight += 1;
    const task = this.processAsset(assetId, jobId)
      .catch((err) =>
        this.logger.error(
          `Inline media processing failed for asset ${assetId}: ${err instanceof Error ? err.message : String(err)}`,
        ),
      )
      .finally(() => {
        MediaProcessingService.inlineInFlight -= 1;
      });
    MediaProcessingService.inlineQueue = task;
    return task;
  }

  async processAsset(assetId: string, jobId: string) {
    const [asset] = await this.repo.findById(assetId, true);
    if (!asset) return;

    await this.repo.updateProcessingJob(jobId, { status: 'processing', startedAt: new Date(), attempts: 1 });

    try {
      if (asset.assetType === 'image' && asset.mimeType !== 'image/svg+xml') {
        await this.processImage(asset);
      }
      await this.repo.updateProcessingJob(jobId, {
        status: 'completed',
        completedAt: new Date(),
        result: { processed: true },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Processing failed';
      this.logger.error(`Media processing failed for ${assetId}: ${message}`);
      await this.repo.updateProcessingJob(jobId, {
        status: 'failed',
        lastError: message,
        completedAt: new Date(),
      });
    }
  }

  private async processImage(asset: {
    id: string;
    r2Key: string;
    filename: string;
    mimeType: string;
  }) {
    const buffer = await this.storage.downloadBuffer(asset.r2Key);
    const image = sharp(buffer, { failOn: 'none' });
    const metadata = await image.metadata();
    const width = metadata.width ?? null;
    const height = metadata.height ?? null;

    let phash: string | null = null;
    try {
      // bits=16 → 64 hex chars (column is varchar(64))
      const raw = await imghash.hash(buffer, 16);
      phash = typeof raw === 'string' ? raw.slice(0, 64) : null;
    } catch {
      phash = null;
    }

    const blurBuffer = await sharp(buffer)
      .resize(20, 20, { fit: 'inside' })
      .webp({ quality: 20 })
      .toBuffer();
    // Compact placeholder for LQIP (not a full blurhash string); keep under column limit
    const blurHash = blurBuffer.toString('base64').slice(0, 255);

    await this.repo.update(asset.id, {
      width,
      height,
      phash,
      blurHash,
    } as never);

    for (const variant of VARIANT_SIZES) {
      const format: 'jpeg' | 'png' | 'webp' | 'avif' = variant.format ?? (asset.mimeType === 'image/png' ? 'png' : 'jpeg');
      const mimeType =
        format === 'webp' ? 'image/webp'
        : format === 'avif' ? 'image/avif'
        : format === 'png' ? 'image/png'
        : 'image/jpeg';

      const resized = await sharp(buffer)
        .rotate()
        .resize({ width: variant.width, withoutEnlargement: true })
        .toFormat(format, { quality: format === 'jpeg' ? 82 : 80 })
        .toBuffer();

      const meta = await sharp(resized).metadata();
      const variantKey = `variants/${asset.id}/${variant.type}-${generateSecureToken(6)}.${format}`;
      const uploaded = await this.storage.uploadBuffer(variantKey, resized, mimeType);

      await this.repo.createVariant({
        assetId: asset.id,
        variantType: variant.type,
        r2Key: variantKey,
        publicUrl: uploaded.publicUrl,
        mimeType,
        width: meta.width ?? null,
        height: meta.height ?? null,
        sizeBytes: uploaded.sizeBytes,
      });
    }

    const blurKey = `variants/${asset.id}/blur.webp`;
    const blurUploaded = await this.storage.uploadBuffer(blurKey, blurBuffer, 'image/webp');
    await this.repo.createVariant({
      assetId: asset.id,
      variantType: 'blur',
      r2Key: blurKey,
      publicUrl: blurUploaded.publicUrl,
      mimeType: 'image/webp',
      width: 20,
      height: 20,
      sizeBytes: blurBuffer.length,
    });

  }

  hammingDistance(a: string, b: string): number {
    if (a.length !== b.length) return Infinity;
    let dist = 0;
    for (let i = 0; i < a.length; i++) {
      const n1 = parseInt(a[i]!, 16);
      const n2 = parseInt(b[i]!, 16);
      let x = n1 ^ n2;
      while (x > 0) {
        dist += x & 1;
        x >>= 1;
      }
    }
    return dist;
  }
}
