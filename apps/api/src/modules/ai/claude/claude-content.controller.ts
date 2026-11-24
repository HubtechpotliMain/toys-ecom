import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { AdminOnly, RequirePermissions } from '../../../common/decorators';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../../common/decorators/current-user.decorator';
import { clampLimit } from '../../../common/utils/clamp-limit';
import { ClaudeContentService } from './claude-content.service';
import { ClaudeReviewService } from './claude-review.service';
import { CLAUDE_PRICES } from './claude-pricing';
import { AiContentService } from '../services/ai-content.service';

const MODELS = Object.keys(CLAUDE_PRICES);

function pickModel(model: unknown): string | undefined {
  if (model === undefined || model === null || model === '') return undefined;
  if (typeof model !== 'string' || !MODELS.includes(model)) {
    throw new BadRequestException(`model must be one of: ${MODELS.join(', ')}`);
  }
  return model;
}

class GenerateOneDto {
  @IsUUID()
  productId!: string;

  @IsOptional()
  @IsIn(MODELS)
  model?: string;

  /** false = preview only (eval); true = also write drafts to the review queue */
  @IsOptional()
  @IsBoolean()
  writeDrafts?: boolean;

  /** Facts staff typed from the box or the supplier for this run. Treated as product facts. */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  staffNotes?: string;
}

class ApproveDraftDto {
  /** Reviewer's edited text; omit to approve the draft as written. */
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  content?: string;
}

class RejectDraftDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

class BatchDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @IsUUID('all', { each: true })
  productIds!: string[];

  @IsOptional()
  @IsIn(MODELS)
  model?: string;
}

/**
 * Claude product content drafts.
 *
 * Every route here writes drafts at most. Approving a draft (the existing
 * PATCH admin/ai/content/:id/approve) is the only way text reaches a product.
 */
@ApiTags('ai')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/ai/claude')
export class ClaudeContentController {
  constructor(
    private readonly content: ClaudeContentService,
    private readonly review: ClaudeReviewService,
    private readonly drafts: AiContentService,
  ) {}

  @RequirePermissions('ai:read')
  @Get('budget')
  budget() {
    return this.content.budget();
  }

  @RequirePermissions('ai:write')
  @Post('content-pack')
  generateOne(@Body() dto: GenerateOneDto, @CurrentUser() admin: JwtPayload) {
    return this.content.generateOne(dto.productId, {
      model: dto.model,
      writeDrafts: dto.writeDrafts === true,
      userId: admin.sub,
      staffNotes: dto.staffNotes,
    });
  }

  @RequirePermissions('ai:read')
  @Post('batches/plan')
  plan(@Body() dto: BatchDto) {
    return this.content.planBatch(dto.productIds, dto.model);
  }

  @RequirePermissions('ai:write')
  @Post('batches')
  submit(@Body() dto: BatchDto, @CurrentUser() admin: JwtPayload) {
    return this.content.submitBatch(dto.productIds, { model: dto.model, userId: admin.sub });
  }

  /** Estimate for every active product (the whole catalogue backlog). */
  @RequirePermissions('ai:read')
  @Post('batches/plan-all')
  async planAll(@Body() dto: { model?: string }) {
    return this.content.planBatch(await this.content.activeProductIds(), pickModel(dto?.model));
  }

  @RequirePermissions('ai:write')
  @Post('batches/all')
  async submitAll(@Body() dto: { model?: string }, @CurrentUser() admin: JwtPayload) {
    return this.content.submitBatch(await this.content.activeProductIds(), {
      model: pickModel(dto?.model),
      userId: admin.sub,
    });
  }

  @RequirePermissions('ai:read')
  @Get('batches')
  listBatches() {
    return this.content.listBatches();
  }

  /** Checks the batch; once it has ended, writes the results as drafts (once). */
  @RequirePermissions('ai:write')
  @Post('batches/:jobId/refresh')
  refresh(@Param('jobId', new ParseUUIDPipe()) jobId: string) {
    return this.content.refreshBatch(jobId);
  }

  /** Products with undecided content-pack drafts, each draft beside the live value and its fact-check flags. */
  @RequirePermissions('ai:read')
  @Get('review')
  reviewQueue(@Query('limit') limit?: string, @Query('offset') offset?: string) {
    return this.review.queue(clampLimit(limit, 20, 50), Math.max(0, Number(offset) || 0));
  }

  /** Apply one draft to its product field (the reviewer may edit it first). */
  @RequirePermissions('ai:content:approve')
  @Post('drafts/:id/approve')
  approve(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ApproveDraftDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.drafts.approve(id, admin.sub, dto.content);
  }

  @RequirePermissions('ai:content:approve')
  @Post('drafts/:id/reject')
  reject(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: RejectDraftDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.drafts.reject(id, admin.sub, dto.reason);
  }
}
