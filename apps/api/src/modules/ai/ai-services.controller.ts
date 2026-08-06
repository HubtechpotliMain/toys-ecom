import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsArray, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { ProductAiService } from './services/product-ai.service';
import { SeoAiService } from './services/seo-ai.service';
import { AiJobService } from './jobs/ai-job.service';
import { MarketingAiService } from './services/marketing-ai.service';
import { TranslationAiService } from './services/translation-ai.service';
import { ImageAiService } from './services/image-ai.service';
import { ProductCompleteService } from './services/product-complete.service';

class ProductGenerateDto {
  @IsUUID() productId!: string;
  @IsArray() @IsString({ each: true }) fields!: string[];
}

class ProductCompleteDto {
  @IsUUID() productId!: string;
}

class SeoProductMetaDto {
  @IsUUID() productId!: string;
  @IsArray() @IsString({ each: true }) fields!: Array<'meta_title' | 'meta_description'>;
}

class BulkSeoProductMetaDto {
  @IsArray() @IsUUID(undefined, { each: true }) productIds!: string[];
  @IsArray() @IsString({ each: true }) fields!: Array<'meta_title' | 'meta_description'>;
}

class SeoPageMetaDto {
  @IsString() @MaxLength(50) pageType!: string;
  @IsString() @MaxLength(200) title!: string;
  @IsString() @MaxLength(300) path!: string;
  @IsOptional() @IsString() description?: string;
  @IsArray() @IsString({ each: true }) fields!: Array<'meta_title' | 'meta_description'>;
}

class MarketingCampaignDto {
  @IsString() @MaxLength(150) campaignName!: string;
  @IsOptional() @IsString() audience?: string;
  @IsOptional() @IsString() tone?: string;
  @IsIn(['social', 'email', 'sms', 'push', 'homepage']) channel!: 'social' | 'email' | 'sms' | 'push' | 'homepage';
  @IsOptional() @IsString() productNames?: string;
  @IsOptional() @IsArray() fields?: Array<'headline' | 'body' | 'cta'>;
}

class MarketingEmailDto {
  @IsString() @MaxLength(200) subjectHint!: string;
  @IsOptional() @IsString() audience?: string;
  @IsOptional() @IsString() productNames?: string;
  @IsOptional() @IsArray() fields?: Array<'subject' | 'preheader' | 'body'>;
}

class TranslateDto {
  @IsString() text!: string;
  @IsString() @MaxLength(10) sourceLocale!: string;
  @IsString() @MaxLength(10) targetLocale!: string;
  @IsOptional() @IsString() contentType?: string;
  @IsOptional() @IsString() entityType?: string;
  @IsOptional() @IsUUID() entityId?: string;
  @IsOptional() saveDraft?: boolean;
}

class TranslateProductDto {
  @IsIn(['name', 'short_description', 'description']) field!: 'name' | 'short_description' | 'description';
  @IsString() @MaxLength(10) targetLocale!: string;
}

class ImageProductAltDto {
  @IsUUID() imageId!: string;
  @IsOptional() @IsString() productName?: string;
  @IsOptional() @IsString() productSlug?: string;
  @IsOptional() @IsInt() @Min(1) imageIndex?: number;
  @IsOptional() @IsString() @MaxLength(40) imageRole?: string;
  @IsOptional() @IsString() imageUrl?: string;
}

class ImageMediaMetadataDto {
  @IsString() filename!: string;
  @IsOptional() @IsString() originalFilename?: string;
  @IsString() mimeType!: string;
  @IsOptional() width?: number;
  @IsOptional() height?: number;
  @IsArray() fields!: Array<'alt_text' | 'caption' | 'seo_filename' | 'tags' | 'accessibility_description'>;
}

@ApiTags('ai-services')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/ai/services')
export class AiServicesController {
  constructor(
    private readonly product: ProductAiService,
    private readonly seo: SeoAiService,
    private readonly marketing: MarketingAiService,
    private readonly translation: TranslationAiService,
    private readonly image: ImageAiService,
    private readonly jobs: AiJobService,
    private readonly productComplete: ProductCompleteService,
  ) {}

  @RequirePermissions('ai:write')
  @Post('product/content')
  productContent(@Body() dto: ProductGenerateDto, @CurrentUser() admin: JwtPayload) {
    return this.product.generateContent(
      dto.productId,
      dto.fields as never,
      admin.sub,
    );
  }

  @RequirePermissions('ai:write')
  @Post('product/generate-complete')
  async generateCompleteProduct(
    @Body() dto: ProductCompleteDto,
    @Query('mode') mode: string | undefined,
    @CurrentUser() admin: JwtPayload,
  ) {
    // Default sync — reliable wizard path (pre-async queue behavior)
    if (mode !== 'async') {
      await this.jobs.cancelActiveProductCompleteJobs(dto.productId);
      const result = await this.productComplete.generateComplete(dto.productId, admin.sub);
      return {
        async: false,
        status: 'completed',
        result,
        written: (result as { written?: string[] }).written ?? [],
      };
    }

    const job = await this.jobs.enqueue({
      jobType: 'product_complete',
      module: 'product',
      feature: 'complete_writer',
      userId: admin.sub,
      metadata: { productId: dto.productId },
      maxAttempts: 2,
    });
    return { id: job!.id, jobId: job!.id, status: job!.status, async: true, createdAt: job!.createdAt };
  }

  @RequirePermissions('ai:write')
  @Post('product/generate-complete/restart')
  async restartProductComplete(@Body() dto: ProductCompleteDto, @CurrentUser() admin: JwtPayload) {
    const job = await this.jobs.forceRestartProductComplete(dto.productId, admin.sub);
    return { id: job.id, jobId: job.id, status: job.status, async: true, createdAt: job.createdAt };
  }

  @RequirePermissions('ai:read')
  @Get('product/:productId/active-job')
  async getActiveProductCompleteJob(@Param('productId') productId: string) {
    const job = await this.jobs.getActiveProductCompleteJob(productId);
    if (!job) return { job: null };
    return { job: { id: job.id, status: job.status, createdAt: job.createdAt, metadata: job.metadata } };
  }

  @RequirePermissions('ai:seo:write')
  @Post('seo/product-meta')
  seoProductMeta(@Body() dto: SeoProductMetaDto, @CurrentUser() admin: JwtPayload) {
    return this.seo.generateProductMeta(dto.productId, dto.fields, admin.sub);
  }

  @RequirePermissions('ai:seo:write')
  @Post('seo/bulk-product-meta')
  bulkSeoProductMeta(@Body() dto: BulkSeoProductMetaDto, @CurrentUser() admin: JwtPayload) {
    return this.jobs.enqueue({
      jobType: 'bulk_seo_product_meta',
      module: 'seo',
      feature: 'product_meta_bulk',
      userId: admin.sub,
      metadata: { fields: dto.fields },
      items: dto.productIds.map((productId) => ({
        key: productId,
        variables: { productId },
      })),
    });
  }

  @RequirePermissions('ai:seo:write')
  @Post('seo/page-meta')
  seoPageMeta(@Body() dto: SeoPageMetaDto, @CurrentUser() admin: JwtPayload) {
    return this.seo.generatePageMeta(dto, admin.sub);
  }

  @RequirePermissions('ai:write')
  @Post('marketing/campaign')
  marketingCampaign(@Body() dto: MarketingCampaignDto, @CurrentUser() admin: JwtPayload) {
    return this.marketing.generateCampaignCopy(dto, admin.sub);
  }

  @RequirePermissions('ai:write')
  @Post('marketing/email')
  marketingEmail(@Body() dto: MarketingEmailDto, @CurrentUser() admin: JwtPayload) {
    return this.marketing.generateEmailCopy(dto, admin.sub);
  }

  @RequirePermissions('ai:write')
  @Post('translation/translate')
  translate(@Body() dto: TranslateDto, @CurrentUser() admin: JwtPayload) {
    return this.translation.translate(dto, admin.sub);
  }

  @RequirePermissions('ai:write')
  @Post('translation/product/:productId')
  translateProduct(
    @Param('productId') productId: string,
    @Body() dto: TranslateProductDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.translation.translateProduct(productId, dto, admin.sub);
  }

  @RequirePermissions('ai:write')
  @Post('image/product-alt')
  imageProductAlt(@Body() dto: ImageProductAltDto, @CurrentUser() admin: JwtPayload) {
    return this.image.generateProductAlt(dto, admin.sub);
  }

  @RequirePermissions('ai:write')
  @Post('image/media-metadata')
  imageMediaMetadata(@Body() dto: ImageMediaMetadataDto, @CurrentUser() admin: JwtPayload) {
    return this.image.generateMediaMetadata(dto, admin.sub);
  }
}
