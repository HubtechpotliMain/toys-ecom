import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const modules = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'modules');
const created = [];
function w(rel, c) {
  const f = path.join(modules, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, c.trimStart() + '\n');
  created.push(`src/modules/${rel}`);
}

// MEDIA
w('media/media.service.ts', `import { BadRequestException, Injectable } from '@nestjs/common';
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
        endpoint: \`https://\${r2.accountId}.r2.cloudflarestorage.com\`,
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
    const key = \`uploads/\${Date.now()}-\${generateSecureToken(8)}-\${filename}\`;
    const command = new PutObjectCommand({ Bucket: this.config.r2.bucketName, Key: key, ContentType: contentType });
    const uploadUrl = await getSignedUrl(this.client, command, { expiresIn: 3600 });
    const publicUrl = this.config.r2.publicUrl ? \`\${this.config.r2.publicUrl}/\${key}\` : uploadUrl.split('?')[0];
    return { uploadUrl, key, publicUrl, expiresIn: 3600 };
  }
}`);

w('media/media.controller.ts', `import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { MediaService } from './media.service';
import { IsInt, IsString, Max, Min } from 'class-validator';

class PresignDto { @IsString() filename!: string; @IsString() contentType!: string; @IsInt() @Min(1) @Max(10485760) size!: number; }

@ApiTags('media')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/media')
export class MediaController {
  constructor(private readonly media: MediaService) {}
  @RequirePermissions('media:write') @Post('presign') presign(@Body() dto: PresignDto) {
    return this.media.getPresignedUrl(dto.filename, dto.contentType, dto.size);
  }
}`);

w('media/media.module.ts', `import { Module } from '@nestjs/common';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';
@Module({ controllers: [MediaController], providers: [MediaService], exports: [MediaService] })
export class MediaModule {}`);

// SEARCH
w('search/search.service.ts', `import { Injectable, OnModuleInit } from '@nestjs/common';
import { MeiliSearch } from 'meilisearch';
import { AppConfigService } from '../../config/config.service';
import { CatalogRepository } from '../catalog/catalog.repository';
import { QueueService } from '../../queue/queue.module';
import { QUEUE_NAMES } from '../../common/constants';

@Injectable()
export class SearchService implements OnModuleInit {
  private client: MeiliSearch;
  private index = 'products';

  constructor(
    private readonly config: AppConfigService,
    private readonly catalog: CatalogRepository,
    private readonly queue: QueueService,
  ) {
    this.client = new MeiliSearch({ host: config.meilisearchHost, apiKey: config.meilisearchApiKey });
  }

  onModuleInit() {
    this.queue.registerWorker(QUEUE_NAMES.SEARCH_SYNC, async (job) => {
      const { productId, action } = job.data as { productId: string; action: string };
      if (action === 'delete') await this.deleteProduct(productId);
      else await this.syncProduct(productId);
    });
  }

  async syncProduct(productId: string) {
    const [product] = await this.catalog.findProduct(productId);
    if (!product) return;
    const variants = await this.catalog.getVariants(productId);
    const images = await this.catalog.getImages(productId);
    await this.client.index(this.index).addDocuments([{
      id: product.id, name: product.name, slug: product.slug, description: product.description,
      basePrice: parseFloat(product.basePrice), isActive: product.isActive, isFeatured: product.isFeatured,
      categoryId: product.categoryId, brandId: product.brandId, variantCount: variants.length,
      imageUrl: images[0]?.url ?? null,
    }], { primaryKey: 'id' });
  }

  async deleteProduct(productId: string) {
    await this.client.index(this.index).deleteDocument(productId);
  }

  async search(q: string, filters?: { categoryId?: string; minPrice?: number; maxPrice?: number }, limit = 20, offset = 0) {
    const filterParts: string[] = ['isActive = true'];
    if (filters?.categoryId) filterParts.push(\`categoryId = "\${filters.categoryId}"\`);
    if (filters?.minPrice !== undefined) filterParts.push(\`basePrice >= \${filters.minPrice}\`);
    if (filters?.maxPrice !== undefined) filterParts.push(\`basePrice <= \${filters.maxPrice}\`);
    const result = await this.client.index(this.index).search(q, { filter: filterParts.join(' AND '), limit, offset });
    return { hits: result.hits, total: result.estimatedTotalHits ?? result.hits.length, query: q };
  }

  async reindexAll() {
    const { data } = await (async () => {
      const items = await this.catalog.listProducts({ limit: 1000, offset: 0 });
      return { data: items };
    })();
    for (const p of data) await this.syncProduct(p.id);
    return { indexed: data.length };
  }
}`);

w('search/search.controller.ts', `import { Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { SearchService } from './search.service';
import { IsOptional, IsString } from 'class-validator';

class SearchQueryDto { @IsString() q!: string; @IsOptional() @IsString() categoryId?: string; }

@ApiTags('search')
@Controller()
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Public() @Get('search') query(@Query() dto: SearchQueryDto) {
    return this.search.search(dto.q, { categoryId: dto.categoryId });
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('search:write')
  @Post('admin/search/reindex') reindex() { return this.search.reindexAll(); }
}`);

w('search/search.module.ts', `import { Module } from '@nestjs/common';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';
import { CatalogModule } from '../catalog/catalog.module';
@Module({ imports: [CatalogModule], controllers: [SearchController], providers: [SearchService], exports: [SearchService] })
export class SearchModule {}`);

// REVIEWS
w('reviews/reviews.repository.ts', `import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { createDatabase, reviewImages, reviews } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class ReviewsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  create(d: typeof reviews.$inferInsert) { return this.db.insert(reviews).values(d).returning(); }
  findById(id: string) { return this.db.select().from(reviews).where(and(eq(reviews.id, id), isNull(reviews.deletedAt))).limit(1); }
  listByProduct(productId: string, status = 'approved') { return this.db.select().from(reviews).where(and(eq(reviews.productId, productId), eq(reviews.status, status), isNull(reviews.deletedAt))).orderBy(desc(reviews.createdAt)); }
  listPending() { return this.db.select().from(reviews).where(and(eq(reviews.status, 'pending'), isNull(reviews.deletedAt))); }
  update(id: string, d: Partial<typeof reviews.$inferInsert>) { return this.db.update(reviews).set({ ...d, updatedAt: new Date() }).where(eq(reviews.id, id)).returning(); }
  addImages(items: (typeof reviewImages.$inferInsert)[]) { return this.db.insert(reviewImages).values(items); }
}`);

w('reviews/reviews.service.ts', `import { Injectable, NotFoundException } from '@nestjs/common';
import { ReviewsRepository } from './reviews.repository';

@Injectable()
export class ReviewsService {
  constructor(private readonly repo: ReviewsRepository) {}

  async create(userId: string, data: { productId: string; rating: number; title?: string; comment: string }) {
    const [review] = await this.repo.create({ ...data, userId, status: 'pending' });
    return review;
  }

  listByProduct(productId: string) { return this.repo.listByProduct(productId); }
  listPending() { return this.repo.listPending(); }

  async moderate(id: string, status: 'approved' | 'rejected') {
    const [r] = await this.repo.update(id, { status });
    if (!r) throw new NotFoundException('Review not found');
    return r;
  }
}`);

w('reviews/reviews.controller.ts', `import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { ReviewsService } from './reviews.service';
import { IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

class CreateReviewDto { @IsUUID() productId!: string; @IsInt() @Min(1) @Max(5) rating!: number; @IsOptional() @IsString() title?: string; @IsString() comment!: string; }
class ModerateDto { @IsString() status!: 'approved' | 'rejected'; }

@ApiTags('reviews')
@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Public() @Get('products/:productId/reviews') list(@Param('productId') productId: string) { return this.reviews.listByProduct(productId); }
  @ApiBearerAuth() @Post('reviews') create(@CurrentUser() user: JwtPayload, @Body() dto: CreateReviewDto) { return this.reviews.create(user.sub, dto); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('reviews:write') @Get('admin/reviews/pending') pending() { return this.reviews.listPending(); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('reviews:write') @Patch('admin/reviews/:id') moderate(@Param('id') id: string, @Body() dto: ModerateDto) { return this.reviews.moderate(id, dto.status); }
}`);

w('reviews/reviews.module.ts', `import { Module } from '@nestjs/common';
import { ReviewsController } from './reviews.controller';
import { ReviewsRepository } from './reviews.repository';
import { ReviewsService } from './reviews.service';
@Module({ controllers: [ReviewsController], providers: [ReviewsService, ReviewsRepository] })
export class ReviewsModule {}`);

console.log('Part6:', created.length);
