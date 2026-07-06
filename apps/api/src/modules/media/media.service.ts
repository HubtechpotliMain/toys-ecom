import { BadRequestException, Injectable } from '@nestjs/common';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { AppConfigService } from '../../config/config.service';
import { generateSecureToken } from '@repo/utils';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4'];
const MAX_SIZE = 10 * 1024 * 1024;

@Injectable()
export class MediaService {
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
}
