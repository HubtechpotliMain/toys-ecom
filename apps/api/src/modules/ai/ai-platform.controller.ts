import { Body, Controller, Get, Param, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsNumber, IsObject, IsOptional, IsString, IsIn, MaxLength, Min, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import type { Response } from 'express';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { AiPlatformRepository } from './ai-platform.repository';
import { ProviderManagerService } from './providers/provider-manager.service';
import { AppConfigService } from '../../config/config.service';
import { PromptService } from './prompts/prompt.service';
import { AiJobService } from './jobs/ai-job.service';
import { AiCacheService } from './cache/ai-cache.service';
import { AiCostService } from './cost/ai-cost.service';
import { AiGatewayService } from './gateway/ai-gateway.service';
import { QueueService } from '../../queue/queue.module';
import { RedisService } from '../../redis/redis.module';
class CreatePromptDto {
  @IsString() @MaxLength(100) slug!: string;
  @IsString() @MaxLength(150) name!: string;
  @IsString() @MaxLength(50) module!: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() systemPrompt?: string;
  @IsOptional() @IsString() userPromptTemplate?: string;
  @IsOptional() @IsNumber() temperature?: number;
  @IsOptional() @IsNumber() @Min(1) maxTokens?: number;
  @IsOptional() @IsString() model?: string;
  @IsOptional() @IsString() provider?: string;
}

class UpdatePromptDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() module?: string;
}

class CreateVersionDto {
  @IsOptional() @IsString() fromVersionId?: string;
  @IsOptional() @IsString() systemPrompt?: string;
  @IsOptional() @IsString() userPromptTemplate?: string;
  @IsOptional() @IsNumber() temperature?: number;
  @IsOptional() @IsNumber() @Min(1) maxTokens?: number;
  @IsOptional() @IsString() model?: string;
  @IsOptional() @IsString() provider?: string;
  @IsOptional() @IsString() responseFormat?: string;
  @IsOptional() @IsString() notes?: string;
}

class UpdateVersionDto {
  @IsOptional() @IsString() systemPrompt?: string;
  @IsOptional() @IsString() userPromptTemplate?: string;
  @IsOptional() @IsNumber() temperature?: number;
  @IsOptional() @IsNumber() @Min(1) maxTokens?: number;
  @IsOptional() @IsString() model?: string;
  @IsOptional() @IsString() provider?: string;
  @IsOptional() @IsString() responseFormat?: string;
  @IsOptional() @IsString() notes?: string;
}

class PromoteDto {
  @IsIn(['testing', 'production']) to!: 'testing' | 'production';
}

class TestVersionDto {
  @IsObject() variables!: Record<string, string | number | boolean | null>;
}

class AiJobItemDto {
  @IsString() key!: string;
  @IsObject() variables!: Record<string, string>;
}

class CreateAiJobDto {
  @IsIn(['gateway_complete', 'bulk_prompt']) jobType!: 'gateway_complete' | 'bulk_prompt';
  @IsString() @MaxLength(50) module!: string;
  @IsString() @MaxLength(80) feature!: string;
  @IsOptional() @IsString() promptSlug?: string;
  @IsOptional() @IsString() promptVersionId?: string;
  @IsOptional() @IsObject() variables?: Record<string, string>;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => AiJobItemDto) items?: AiJobItemDto[];
  @IsOptional() @IsNumber() priority?: number;
  @IsOptional() @IsNumber() @Min(1) maxAttempts?: number;
}

class StreamDto {
  @IsString() @MaxLength(50) module!: string;
  @IsString() @MaxLength(80) feature!: string;
  @IsOptional() @IsString() promptSlug?: string;
  @IsOptional() @IsString() promptVersionId?: string;
  @IsOptional() @IsObject() variables?: Record<string, string>;
  @IsOptional() @IsString() provider?: string;
  @IsOptional() @IsString() model?: string;
  @IsOptional() @IsIn(['json', 'text']) responseFormat?: 'json' | 'text';
}

@ApiTags('ai-platform')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/ai')
export class AiPlatformController {
  constructor(
    private readonly repo: AiPlatformRepository,
    private readonly providers: ProviderManagerService,
    private readonly config: AppConfigService,
    private readonly prompts: PromptService,
    private readonly jobs: AiJobService,
    private readonly cache: AiCacheService,
    private readonly cost: AiCostService,
    private readonly gateway: AiGatewayService,
    private readonly queue: QueueService,
    private readonly redis: RedisService,
  ) {}

  @RequirePermissions('ai:read')
  @Get('health')
  health() {
    return {
      gateway: 'ok',
      defaultProvider: this.config.ai.defaultProvider,
      openaiConfigured: this.config.ai.openaiEnabled,
      geminiConfigured: this.config.ai.geminiEnabled,
      hasLiveProvider: this.providers.hasLiveProvider(),
      stubAllowed: this.config.ai.allowStub,
      cacheEnabled: this.config.ai.cacheEnabled,
      cacheTtlSeconds: this.config.ai.cacheTtlSeconds,
      streamEnabled: this.config.ai.streamEnabled,
      jobConcurrency: this.config.ai.jobConcurrency,
      queueEnabled: this.queue.enabled,
      redisDegraded: this.redis.isDegraded,
      executionMode: this.queue.enabled ? 'bull' : 'local',
      providers: this.providers.list(),
    };
  }

  @RequirePermissions('ai:provider')
  @Get('providers')
  async providersList() {
    const rows = await this.repo.listProviders();
    const runtime = this.providers.list();
    return rows.map((p) => ({
      ...p,
      configured: runtime.find((r) => r.code === p.code)?.configured ?? false,
      runtimeEnabled: runtime.find((r) => r.code === p.code)?.enabled ?? false,
    }));
  }

  @RequirePermissions('ai:read')
  @Get('prompts')
  listPrompts(@Query('module') module?: string) {
    return this.prompts.list(module);
  }

  @RequirePermissions('ai:prompt')
  @Post('prompts')
  createPrompt(@Body() dto: CreatePromptDto, @CurrentUser() admin: JwtPayload) {
    return this.prompts.createTemplate({ ...dto, adminId: admin.sub });
  }

  @RequirePermissions('ai:read')
  @Get('prompts/:slug')
  promptDetail(@Param('slug') slug: string) {
    return this.prompts.getDetail(slug);
  }

  @RequirePermissions('ai:prompt')
  @Patch('prompts/:slug')
  updatePrompt(
    @Param('slug') slug: string,
    @Body() dto: UpdatePromptDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.prompts.updateTemplate(slug, { ...dto, adminId: admin.sub });
  }

  @RequirePermissions('ai:prompt')
  @Post('prompts/:slug/versions/compare')
  compareVersions(
    @Param('slug') slug: string,
    @Body() body: { fromVersionId: string; toVersionId: string },
  ) {
    return this.prompts.compare(slug, body.fromVersionId, body.toVersionId);
  }

  @RequirePermissions('ai:prompt')
  @Post('prompts/:slug/versions')
  createVersion(
    @Param('slug') slug: string,
    @Body() dto: CreateVersionDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.prompts.createVersion(slug, { ...dto, adminId: admin.sub });
  }

  @RequirePermissions('ai:prompt')
  @Patch('prompts/:slug/versions/:versionId')
  updateVersion(
    @Param('slug') slug: string,
    @Param('versionId') versionId: string,
    @Body() dto: UpdateVersionDto,
  ) {
    return this.prompts.updateVersion(slug, versionId, dto);
  }

  @RequirePermissions('ai:prompt')
  @Post('prompts/:slug/versions/:versionId/promote')
  promote(
    @Param('slug') slug: string,
    @Param('versionId') versionId: string,
    @Body() dto: PromoteDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.prompts.promote(slug, versionId, dto.to, admin.sub);
  }

  @RequirePermissions('ai:prompt')
  @Post('prompts/:slug/versions/:versionId/rollback')
  rollback(
    @Param('slug') slug: string,
    @Param('versionId') versionId: string,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.prompts.rollback(slug, versionId, admin.sub);
  }

  @RequirePermissions('ai:write')
  @Post('prompts/:slug/versions/:versionId/test')
  testVersion(
    @Param('slug') slug: string,
    @Param('versionId') versionId: string,
    @Body() dto: TestVersionDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.prompts.testVersion(slug, versionId, dto.variables ?? {}, admin.sub);
  }

  @RequirePermissions('ai:logs')
  @Get('logs')
  logs(
    @Query('module') module?: string,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.repo.listRequestLogs({
      module,
      status,
      limit: limit ? Number(limit) : 50,
      offset: offset ? Number(offset) : 0,
    });
  }

  @RequirePermissions('ai:analytics')
  @Get('usage')
  usage(@Query('days') days?: string) {
    return this.repo.usageSummary(days ? Number(days) : 30);
  }

  @RequirePermissions('ai:cost')
  @Get('cost')
  async costSummary(@Query('days') days?: string) {
    const d = days ? Number(days) : 30;
    const [summary, daily, byModule, byProvider] = await Promise.all([
      this.cost.summary(d),
      this.cost.daily(d),
      this.cost.byModule(d),
      this.cost.byProvider(d),
    ]);
    return { summary, daily, byModule, byProvider };
  }

  @RequirePermissions('ai:cost')
  @Post('cost/rollup')
  rollupCost(@Query('days') days?: string) {
    return this.cost.rollupRecent(days ? Number(days) : 1);
  }

  @RequirePermissions('ai:read')
  @Get('cache/stats')
  cacheStats() {
    return this.cache.stats();
  }

  @RequirePermissions('ai:write')
  @Post('cache/invalidate')
  invalidateCache(@Body() body?: { pattern?: string }) {
    return this.cache.invalidate(body?.pattern ?? 'ai:resp:*');
  }

  @RequirePermissions('ai:write')
  @Post('jobs')
  createJob(@Body() dto: CreateAiJobDto, @CurrentUser() admin: JwtPayload) {
    return this.jobs.enqueue({ ...dto, userId: admin.sub });
  }

  @RequirePermissions('ai:read')
  @Get('jobs')
  listJobs(
    @Query('status') status?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.jobs.list({
      status,
      limit: limit ? Number(limit) : 50,
      offset: offset ? Number(offset) : 0,
    });
  }

  @RequirePermissions('ai:read')
  @Get('jobs/:id')
  getJob(@Param('id') id: string) {
    return this.jobs.get(id);
  }

  @RequirePermissions('ai:write')
  @Post('jobs/:id/cancel')
  cancelJob(@Param('id') id: string) {
    return this.jobs.cancel(id);
  }

  @RequirePermissions('ai:write')
  @Post('jobs/:id/redispatch')
  redispatchJob(@Param('id') id: string) {
    return this.jobs.redispatch(id);
  }

  @RequirePermissions('ai:write')
  @Post('jobs/:id/force-fail')
  forceFailJob(@Param('id') id: string) {
    return this.jobs.forceFail(id);
  }

  @RequirePermissions('ai:write')
  @Post('stream')
  async stream(@Body() dto: StreamDto, @Res() res: Response, @CurrentUser() admin: JwtPayload) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    // Without this, Railway's edge buffers the whole stream and the caller sees
    // one batched response at the end instead of incremental tokens.
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    try {
      for await (const event of this.gateway.stream({
        module: dto.module,
        feature: dto.feature,
        promptSlug: dto.promptSlug,
        promptVersionId: dto.promptVersionId,
        variables: dto.variables,
        provider: dto.provider as never,
        model: dto.model,
        responseFormat: dto.responseFormat,
        userId: admin.sub,
        skipCache: true,
      })) {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
        if (event.type === 'done' || event.type === 'error') break;
      }
    } catch (err) {
      res.write(
        `data: ${JSON.stringify({ type: 'error', error: err instanceof Error ? err.message : 'Stream failed' })}\n\n`,
      );
    }
    res.end();
  }
}
