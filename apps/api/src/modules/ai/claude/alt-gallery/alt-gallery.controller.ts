import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { AdminOnly, RequirePermissions } from '../../../../common/decorators';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../../../common/decorators/current-user.decorator';
import { PromptService } from '../../prompts/prompt.service';
import { AltBulkService, ALT_UI_MAX } from './alt-bulk.service';
import { AltGalleryReviewService } from './alt-gallery-review.service';
import { AltGalleryService } from './alt-gallery.service';
import { ALT_GALLERY_PROMPT_SLUG, ALT_GALLERY_SYSTEM } from './alt-gallery.prompt';

const MODES = ['only_missing_or_weak', 'all'] as const;
const ALT_STATUSES = ['missing', 'weak', 'good', 'any'] as const;

class FiltersDto {
  @IsOptional() @IsIn(ALT_STATUSES) altStatus?: (typeof ALT_STATUSES)[number];
  @IsOptional() @IsString() @MaxLength(30) status?: string;
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsUUID() brandId?: string;
  @IsOptional() @IsString() @MaxLength(120) search?: string;
}

class ScopeDto {
  @IsOptional() @IsArray() @ArrayMaxSize(ALT_UI_MAX) @IsUUID('all', { each: true }) productIds?: string[];
  @IsOptional() @ValidateNested() @Type(() => FiltersDto) filters?: FiltersDto;
  @IsOptional() @IsIn(MODES) mode?: (typeof MODES)[number];
}

class GenerateOneDto {
  @IsOptional() @IsIn(MODES) mode?: (typeof MODES)[number];
  /** Smoke test: return the request summary (no base64), raw answer and validator result. */
  @IsOptional() @IsBoolean() debug?: boolean;
}

class ApproveDto {
  @IsOptional() @IsString() @MaxLength(255) alt?: string;
  @IsOptional() @IsBoolean() decorative?: boolean;
}

class ApproveManyDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(300) @IsUUID('all', { each: true }) draftIds!: string[];
  @IsOptional() @IsBoolean() onlyHighConfidence?: boolean;
}

class RejectDto {
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

/**
 * Bulk image alt text with Claude: choose products → dry-run plan → queued
 * jobs → drafts → review → approve. Generating needs ai:seo:write, approving
 * needs ai:content:approve (the same split as Bulk AI SEO). Nothing reaches
 * the website until a person approves it.
 */
@ApiTags('ai')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/ai/alt-gallery')
export class AltGalleryController {
  constructor(
    private readonly bulk: AltBulkService,
    private readonly review: AltGalleryReviewService,
    private readonly engine: AltGalleryService,
    private readonly prompts: PromptService,
  ) {}

  @RequirePermissions('ai:read')
  @Get('catalogue')
  catalogue(
    @Query('altStatus') altStatus?: string,
    @Query('status') status?: string,
    @Query('categoryId') categoryId?: string,
    @Query('brandId') brandId?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    const s = (ALT_STATUSES as readonly string[]).includes(altStatus ?? '') ? (altStatus as (typeof ALT_STATUSES)[number]) : undefined;
    const uuid = (v?: string) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined);
    return this.bulk.catalogue({ altStatus: s, status: status || 'published', categoryId: uuid(categoryId), brandId: uuid(brandId), search: search?.slice(0, 120), page: Number(page) || 1, pageSize: Number(pageSize) || 25 });
  }

  /** Dry run. No AI call, nothing written. */
  @RequirePermissions('ai:read')
  @Post('plan')
  plan(@Body() dto: ScopeDto) {
    return this.bulk.plan({ productIds: dto.productIds, filters: dto.filters, mode: dto.mode, max: ALT_UI_MAX });
  }

  @RequirePermissions('ai:seo:write')
  @Post('runs')
  start(@Body() dto: ScopeDto, @CurrentUser() admin: JwtPayload) {
    return this.bulk.start({ productIds: dto.productIds, filters: dto.filters, mode: dto.mode, userId: admin.sub });
  }

  @RequirePermissions('ai:read')
  @Get('runs')
  runs() {
    return this.bulk.runs();
  }

  @RequirePermissions('ai:seo:write')
  @Post('runs/:runId/cancel')
  cancel(@Param('runId', new ParseUUIDPipe()) runId: string) {
    return this.bulk.cancelRun(runId);
  }

  /** One product now (wizard, smoke test). Writes drafts only. */
  @RequirePermissions('ai:seo:write')
  @Post('products/:id/generate')
  generateOne(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: GenerateOneDto, @CurrentUser() admin: JwtPayload) {
    return this.engine.generateForProduct(id, { mode: dto.mode ?? 'all', userId: admin.sub, debug: dto.debug === true });
  }

  @RequirePermissions('ai:read')
  @Get('review')
  reviewPage(
    @Query('page') page?: string,
    @Query('confidence') confidence?: string,
    @Query('hasIssues') hasIssues?: string,
    @Query('needsManual') needsManual?: string,
    @Query('search') search?: string,
    @Query('productId') productId?: string,
  ) {
    const c = ['high', 'medium', 'low'].includes(confidence ?? '') ? (confidence as 'high' | 'medium' | 'low') : undefined;
    return this.review.review({
      page: Number(page) || 1,
      confidence: c,
      hasIssues: hasIssues === 'true',
      needsManual: needsManual === 'true',
      search: search?.slice(0, 120),
      productId: productId && /^[0-9a-f-]{36}$/i.test(productId) ? productId : undefined,
    });
  }

  @RequirePermissions('ai:content:approve')
  @Post('drafts/:id/approve')
  approve(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: ApproveDto, @CurrentUser() admin: JwtPayload) {
    return this.review.approve(id, { alt: dto.alt, decorative: dto.decorative, userId: admin.sub });
  }

  @RequirePermissions('ai:content:approve')
  @Post('drafts/approve-many')
  approveMany(@Body() dto: ApproveManyDto, @CurrentUser() admin: JwtPayload) {
    return this.review.approveMany(dto.draftIds, admin.sub, { onlyHighConfidence: dto.onlyHighConfidence === true });
  }

  @RequirePermissions('ai:content:approve')
  @Post('products/:id/approve')
  approveProduct(@Param('id', new ParseUUIDPipe()) id: string, @CurrentUser() admin: JwtPayload) {
    return this.review.approveProduct(id, admin.sub);
  }

  @RequirePermissions('ai:content:approve')
  @Post('drafts/:id/reject')
  reject(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: RejectDto, @CurrentUser() admin: JwtPayload) {
    return this.review.reject(id, dto.reason, admin.sub);
  }

  @RequirePermissions('ai:read')
  @Get('quality')
  quality() {
    return this.review.qualityReport();
  }

  @RequirePermissions('ai:read')
  @Get('quality.csv')
  async qualityCsv(@Res() res: Response) {
    const csv = await this.review.qualityCsv();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="image-quality-report.csv"');
    res.send(csv);
  }

  @RequirePermissions('ai:read')
  @Get('spend')
  spend() {
    return this.bulk.spend();
  }

  @RequirePermissions('ai:read')
  @Get('prompt')
  async prompt() {
    const active = await this.engine.systemPrompt();
    return { slug: ALT_GALLERY_PROMPT_SLUG, ...active, builtin: ALT_GALLERY_SYSTEM };
  }

  /**
   * Copies the built-in prompt into the prompt library as a draft, so it can
   * be edited, tested and promoted in Admin → AI → Prompts. Until a version is
   * promoted to production the built-in text keeps being used.
   */
  @RequirePermissions('ai:prompt')
  @Post('prompt/install')
  async installPrompt(@CurrentUser() admin: JwtPayload) {
    // Metadata only: the engine picks the provider from AI Settings on every call.
    const selected = await this.engine.selected();
    return this.prompts.createTemplate({
      slug: ALT_GALLERY_PROMPT_SLUG,
      name: 'Image alt text (whole gallery)',
      module: 'image',
      description: 'System prompt for bulk alt text. The images, catalogue facts and JSON schema are added by the server.',
      adminId: admin.sub,
      systemPrompt: ALT_GALLERY_SYSTEM,
      userPromptTemplate: 'Built by the server: one labelled image block per photo, then the catalogue facts as JSON.',
      variables: [],
      maxTokens: 8192,
      model: selected.model,
      provider: selected.provider,
    });
  }
}
