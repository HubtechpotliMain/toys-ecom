import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { S3Client, PutObjectCommand, HeadObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { AppConfigService } from '../../config/config.service';
import { generateSecureToken } from '@repo/utils';
import { MediaRepository } from './media.repository';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4'];
const MAX_SIZE = 10 * 1024 * 1024;

@Injectable()
export class MediaService {
  private client: S3Client | null = null;

  constructor(
    private readonly config: AppConfigService,
    private readonly repo: MediaRepository,
  ) {
    const r2 = config.r2;
    if (r2.accountId && r2.accessKeyId && r2.secretAccessKey) {
      this.client = new S3Client({
        region: 'auto',
        endpoint: `https://${r2.accountId}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId: r2.accessKeyId, secretAccessKey: r2.secretAccessKey },
      });
    }
  }

  validateUpload(contentType: string, size: number) {
    if (!ALLOWED_TYPES.includes(contentType)) throw new BadRequestException('Invalid file type');
    if (size > MAX_SIZE) throw new BadRequestException('File too large');
    return true;
  }

  async getPresignedUrl(filename: string, contentType: string, size: number) {
    this.validateUpload(contentType, size);
    if (!this.client) throw new BadRequestException('R2 not configured');
    const key = `uploads/${Date.now()}-${generateSecureToken(8)}-${filename}`;
    const command = new PutObjectCommand({ Bucket: this.config.r2.bucketName, Key: key, ContentType: contentType });
    const uploadUrl = await getSignedUrl(this.client, command, { expiresIn: 3600 });
    const publicUrl = this.config.r2.publicUrl ? `${this.config.r2.publicUrl}/${key}` : uploadUrl.split('?')[0];
    return { uploadUrl, key, publicUrl, expiresIn: 3600 };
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
    if (!this.client) throw new BadRequestException('R2 not configured');
    this.validateUpload(input.contentType, input.size);

    const head = await this.client.send(new HeadObjectCommand({
      Bucket: this.config.r2.bucketName,
      Key: input.key,
    })).catch(() => null);
    if (!head) throw new NotFoundException('Uploaded object not found in storage');

    const sizeBytes = Number(head.ContentLength ?? input.size);
    const mimeType = String(head.ContentType ?? input.contentType);
    const etag = head.ETag ? String(head.ETag).replaceAll('"', '') : null;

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
      status: 'active',
      createdBy: input.createdBy ?? null,
      updatedBy: input.createdBy ?? null,
      metadata: {},
    } as never);

    return row;
  }

  list(q?: string, page = 1, limit = 50) {
    const safeLimit = Math.max(1, Math.min(100, limit));
    const safePage = Math.max(1, page);
    const offset = (safePage - 1) * safeLimit;
    return this.repo.list({ q, limit: safeLimit, offset });
  }

  async rename(id: string, filename: string, updatedBy?: string) {
    const [row] = await this.repo.update(id, { filename, updatedBy: updatedBy ?? null } as never);
    if (!row) throw new NotFoundException('Asset not found');
    return row;
  }

  async deleteAsset(id: string, deletedBy?: string) {
    if (!this.client) throw new BadRequestException('R2 not configured');
    const [asset] = await this.repo.findById(id);
    if (!asset) throw new NotFoundException('Asset not found');

    await this.client.send(new DeleteObjectCommand({
      Bucket: this.config.r2.bucketName,
      Key: asset.r2Key,
    })).catch(() => null);

    const [row] = await this.repo.softDelete(id, deletedBy);
    return row;
  }
}
