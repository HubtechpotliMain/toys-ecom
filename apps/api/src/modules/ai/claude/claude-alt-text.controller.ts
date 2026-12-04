import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { AdminOnly, RequirePermissions } from '../../../common/decorators';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../../common/decorators/current-user.decorator';
import { ClaudeAltTextService } from './claude-alt-text.service';
import { ClaudeAltTextReviewService } from './claude-alt-text-review.service';
import { ClaudeAutomationService } from './claude-automation.service';
import { ProviderSelectionService } from '../provider-selection/provider-selection.service';
import { AiSyncBatchService } from '../structured/ai-sync-batch.service';

class AltScopeDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @IsUUID('all', { each: true })
  productIds?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  limit?: number;
}

class AltSampleDto extends AltScopeDto {
  /** false = preview only; true = also write the results to the review queue */
  @IsOptional()
  @IsBoolean()
  writeDrafts?: boolean;
}

class AltApproveDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  content?: string;

  /** Replace alt text a person already wrote. Off unless asked for. */
  @IsOptional()
  @IsBoolean()
  overwrite?: boolean;
}

class AltBulkDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  draftIds!: string[];
}

/**
 * Image alt text written by Claude vision.
 *
 * Generation routes create drafts only. Alt text reaches an image through
 * `approve`, which by default fills empty alt text and never replaces what a
 * person wrote.
 */
@ApiTags('ai')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/ai/claude/alt-text')
export class ClaudeAltTextController {
  constructor(
    private readonly altText: ClaudeAltTextService,
    private readonly reviewer: ClaudeAltTextReviewService,
    private readonly automation: ClaudeAutomationService,
    private readonly selection: ProviderSelectionService,
    private readonly syncBatches: AiSyncBatchService,
  ) {}

  @RequirePermissions('ai:read')
  @Get('backlog')
  backlog() {
    return this.altText.backlog();
  }

  @RequirePermissions('ai:read')
  @Post('plan')
  plan(@Body() dto: AltScopeDto) {
    return this.altText.plan({ productIds: dto.productIds, limit: dto.limit });
  }

  /** A small run now (at most 15 products), to judge accuracy and cost before a batch. */
  @RequirePermissions('ai:write')
  @Post('sample')
  sample(@Body() dto: AltSampleDto, @CurrentUser() admin: JwtPayload) {
    return this.altText.runSample({ productIds: dto.productIds, maxProducts: dto.limit, writeDrafts: dto.writeDrafts === true, userId: admin.sub });
  }

  @RequirePermissions('ai:write')
  @Post('batches')
  async submit(@Body() dto: AltScopeDto, @CurrentUser() admin: JwtPayload) {
    // OpenAI has no Claude Message Batch: its run is queued product by product.
    if ((await this.selection.resolve('alt_text')).provider === 'openai') {
      return this.syncBatches.submitAltText({ productIds: dto.productIds, limit: dto.limit, userId: admin.sub });
    }
    return this.altText.submitBatch({ productIds: dto.productIds, limit: dto.limit, userId: admin.sub });
  }

  @RequirePermissions('ai:read')
  @Get('batches')
  batches() {
    return this.altText.listBatches();
  }

  @RequirePermissions('ai:write')
  @Post('batches/:jobId/refresh')
  refresh(@Param('jobId', new ParseUUIDPipe()) jobId: string) {
    return this.altText.refreshBatch(jobId);
  }

  /** Collect every finished Claude batch now (content and alt text). The worker also does this every 15 minutes. */
  @RequirePermissions('ai:write')
  @Post('collect')
  collect() {
    return this.automation.collectBatches();
  }

  @RequirePermissions('ai:read')
  @Get('review')
  review(@Query('limit') limit?: string, @Query('offset') offset?: string, @Query('flagged') flagged?: string) {
    return this.reviewer.review({ limit: Number(limit) || undefined, offset: Number(offset) || 0, onlyFlagged: flagged === 'true' });
  }

  @RequirePermissions('ai:content:approve')
  @Post('drafts/:id/approve')
  approve(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: AltApproveDto, @CurrentUser() admin: JwtPayload) {
    return this.reviewer.approve(id, { content: dto.content, overwrite: dto.overwrite === true, userId: admin.sub });
  }

  /** Approves the given drafts that are clean and confident; flagged ones are returned as skipped. */
  @RequirePermissions('ai:content:approve')
  @Post('drafts/approve-clean')
  approveClean(@Body() dto: AltBulkDto, @CurrentUser() admin: JwtPayload) {
    return this.reviewer.approveClean(dto.draftIds, admin.sub);
  }

  /** Approves every waiting draft that passed all checks, 200 at a time. Call again while remainingClean > 0. */
  @RequirePermissions('ai:content:approve')
  @Post('drafts/approve-all-clean')
  approveAllClean(@CurrentUser() admin: JwtPayload) {
    return this.reviewer.approveAllClean(admin.sub);
  }

  @RequirePermissions('ai:read')
  @Get('approved')
  approved(@Query('limit') limit?: string) {
    return this.reviewer.recentlyApproved(Number(limit) || 30);
  }

  @RequirePermissions('ai:content:approve')
  @Post('drafts/:id/reject')
  reject(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.reviewer.reject(id);
  }

  /** Puts back the alt text an approval replaced (usually none). */
  @RequirePermissions('ai:content:approve')
  @Post('drafts/:id/rollback')
  rollback(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.reviewer.rollback(id);
  }
}
