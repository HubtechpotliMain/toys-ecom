import { BadRequestException, Injectable } from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { AppConfigService } from '../../config/config.service';
import { generateSecureToken } from '@repo/utils';
import type { Readable } from 'node:stream';

export const MEDIA_ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/svg+xml',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

export const MEDIA_MAX_SIZE = 50 * 1024 * 1024;

@Injectable()
export class MediaStorageService {
  private client: S3Client | null = null;

  constructor(private readonly config: AppConfigService) {
    const r2 = config.r2;
    if (r2.accountId && r2.accessKeyId && r2.secretAccessKey) {
      this.client = new S3Client({
        region: 'auto',
        endpoint: `https://${r2.accountId}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId: r2.accessKeyId, secretAccessKey: r2.secretAccessKey },
      });
    }
  }

  get isConfigured() {
    return this.client !== null;
  }

  ensureClient(): S3Client {
    if (!this.client) throw new BadRequestException('R2 storage is not configured');
    return this.client;
  }

  validateUpload(contentType: string, size: number) {
    if (!MEDIA_ALLOWED_TYPES.includes(contentType)) {
      throw new BadRequestException(`File type not allowed: ${contentType}`);
    }
    if (size > MEDIA_MAX_SIZE) throw new BadRequestException('File exceeds maximum size of 50MB');
    return true;
  }

  // Validates that the actual file content matches the claimed MIME type using magic bytes.
  // Prevents attackers from disguising malicious files as images by spoofing Content-Type.
  validateMagicBytes(buffer: Buffer, claimedContentType: string): void {
    if (!buffer || buffer.length < 4) throw new BadRequestException('File content is too short to validate');

    const b = buffer;

    const isJpeg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    const isPng = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
    const isGif = b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38;
    const isWebp = b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46
      && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
    const isPdf = b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;
    // ZIP-based (DOCX, XLSX)
    const isZip = b[0] === 0x50 && b[1] === 0x4b && (b[2] === 0x03 || b[2] === 0x05 || b[2] === 0x07);
    // ftyp-box for MP4/AVIF — box offset at byte 4
    const hasFtyp = b.length >= 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70;
    const isAvif = hasFtyp && (
      (b[8] === 0x61 && b[9] === 0x76 && b[10] === 0x69 && b[11] === 0x66) ||
      (b[8] === 0x61 && b[9] === 0x76 && b[10] === 0x69 && b[11] === 0x73)
    );
    const isMp4 = hasFtyp && !isAvif;
    // WebM: EBML header
    const isWebm = b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
    // SVG: must be UTF-8 XML starting with BOM or '<' and containing <svg
    const leadText = b.slice(0, Math.min(256, b.length)).toString('utf8').replace(/^\xef\xbb\xbf/, '').trimStart();
    const isSvg = leadText.startsWith('<?xml') || leadText.startsWith('<svg');

    const MAGIC_MAP: Record<string, boolean> = {
      'image/jpeg': isJpeg,
      'image/png': isPng,
      'image/gif': isGif,
      'image/webp': isWebp,
      'image/avif': isAvif,
      'image/svg+xml': isSvg,
      'video/mp4': isMp4,
      'video/quicktime': isMp4,
      'video/webm': isWebm,
      'application/pdf': isPdf,
      'application/msword': isZip,
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': isZip,
    };

    const matches = MAGIC_MAP[claimedContentType];
    if (matches === undefined) {
      throw new BadRequestException(`File type not supported: ${claimedContentType}`);
    }
    if (!matches) {
      throw new BadRequestException('File content does not match the declared content type');
    }
  }

  resolveAssetType(mimeType: string): 'image' | 'video' | 'document' | 'other' {
    if (mimeType.startsWith('image/')) return 'image';
    if (mimeType.startsWith('video/')) return 'video';
    if (mimeType === 'application/pdf' || mimeType.includes('document') || mimeType.includes('word')) return 'document';
    return 'other';
  }

  buildPublicUrl(key: string) {
    if (this.config.r2.publicUrl) return `${this.config.r2.publicUrl}/${key}`;
    return `https://${this.config.r2.bucketName}.r2.dev/${key}`;
  }

  async getPresignedUploadUrl(filename: string, contentType: string, size: number, prefix = 'uploads') {
    this.validateUpload(contentType, size);
    const client = this.ensureClient();
    // Same sanitization as the direct-upload path (media.service.ts) — the
    // client-supplied filename is untrusted and was previously passed
    // straight into the S3 object key, allowing '/' or '..' sequences.
    const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const key = `${prefix}/${Date.now()}-${generateSecureToken(8)}-${safeFilename}`;
    const command = new PutObjectCommand({
      Bucket: this.config.r2.bucketName,
      Key: key,
      ContentType: contentType,
    });
    const uploadUrl = await getSignedUrl(client, command, { expiresIn: 3600 });
    const publicUrl = this.buildPublicUrl(key);
    return { uploadUrl, key, publicUrl, expiresIn: 3600 };
  }

  async headObject(key: string) {
    const client = this.ensureClient();
    return client.send(new HeadObjectCommand({ Bucket: this.config.r2.bucketName, Key: key }));
  }

  async downloadBuffer(key: string): Promise<Buffer> {
    const client = this.ensureClient();
    const res = await client.send(new GetObjectCommand({ Bucket: this.config.r2.bucketName, Key: key }));
    const stream = res.Body as Readable;
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  /**
   * Cache policy for content-addressed derivatives (`variants/<assetId>/...`),
   * whose keys carry a random token and therefore never change in place.
   * Without an explicit header, R2 and Cloudflare fall back to short default
   * TTLs and browsers revalidate images that cannot possibly have changed —
   * paying latency on every repeat view and egress on every revalidation.
   */
  private static readonly IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable';

  /**
   * Private documents (invoices, credit notes) are served through an
   * authenticated route, never a public URL, so they must not be cached by any
   * shared intermediary.
   */
  private static readonly PRIVATE_CACHE_CONTROL = 'private, no-store';

  private defaultCacheControl(key: string) {
    if (key.startsWith('invoices/') || key.startsWith('credit-notes/')) {
      return MediaStorageService.PRIVATE_CACHE_CONTROL;
    }
    if (key.startsWith('variants/')) return MediaStorageService.IMMUTABLE_CACHE_CONTROL;
    // Direct uploads are keyed `uploads/<epoch-ms>-<name>` and are never
    // rewritten in place either — a replacement is a new key. Without this the
    // public R2 URL carried no Cache-Control at all (confirmed live), so the
    // storefront's image optimizer re-fetched and re-encoded every product
    // image once its own short TTL lapsed.
    if (key.startsWith('uploads/')) return MediaStorageService.IMMUTABLE_CACHE_CONTROL;
    return undefined;
  }

  async uploadBuffer(key: string, buffer: Buffer, contentType: string, cacheControl?: string) {
    const client = this.ensureClient();
    await client.send(
      new PutObjectCommand({
        Bucket: this.config.r2.bucketName,
        Key: key,
        Body: buffer,
        ContentType: contentType,
        CacheControl: cacheControl ?? this.defaultCacheControl(key),
      }),
    );
    return { key, publicUrl: this.buildPublicUrl(key), sizeBytes: buffer.length };
  }

  async deleteObject(key: string) {
    const client = this.ensureClient();
    await client.send(new DeleteObjectCommand({ Bucket: this.config.r2.bucketName, Key: key })).catch(() => null);
  }

  async getSignedDownloadUrl(key: string, expiresIn = 3600) {
    const client = this.ensureClient();
    const command = new GetObjectCommand({ Bucket: this.config.r2.bucketName, Key: key });
    return getSignedUrl(client, command, { expiresIn });
  }
}
