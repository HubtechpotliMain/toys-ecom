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
    const key = `${prefix}/${Date.now()}-${generateSecureToken(8)}-${filename}`;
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

  async uploadBuffer(key: string, buffer: Buffer, contentType: string) {
    const client = this.ensureClient();
    await client.send(
      new PutObjectCommand({
        Bucket: this.config.r2.bucketName,
        Key: key,
        Body: buffer,
        ContentType: contentType,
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
