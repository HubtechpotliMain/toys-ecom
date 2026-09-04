import {
  Body,
  Headers,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  BadRequestException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { PerformanceService } from './performance.service';
import {
  BENCHMARK_TYPES,
  CACHE_NAMESPACES,
  type BenchmarkType,
  type CacheNamespace,
} from './performance.constants';
import { QUEUE_NAMES } from '../../common/constants';
import type { QueueName } from '../../queue/queue.module';

class WebVitalDto {
  @IsString() name!: string;
  @IsNumber() value!: number;
  @IsOptional() @IsString() path?: string;
}

class ClientErrorDto {
  @IsString() @MaxLength(500) message!: string;
  @IsOptional() @IsString() @MaxLength(2000) stack?: string;
  @IsOptional() @IsString() @MaxLength(40) source?: string;
  @IsOptional() @IsString() @MaxLength(64) digest?: string;
  @IsOptional() @IsString() @MaxLength(255) path?: string;
}

class RateLimitDto {
  @IsString() name!: string;
  @IsString() path!: string;
  @IsOptional() @IsString() method?: string;
  @IsNumber() @Min(1) limit!: number;
  @IsNumber() @Min(1) windowSeconds!: number;
}

class BenchmarkDto {
  @IsIn(BENCHMARK_TYPES as unknown as string[]) type!: BenchmarkType;
  @IsOptional() @IsString() target?: string;
}

const LOAD_SCENARIOS = ['health_burst', 'catalog_burst', 'search_burst', 'mixed_burst'] as const;

class LoadTestDto {
  @IsIn(LOAD_SCENARIOS as unknown as string[]) scenario!: (typeof LOAD_SCENARIOS)[number];
  @IsOptional() @IsNumber() @Min(1) concurrency?: number;
  @IsOptional() @IsNumber() @Min(1) iterations?: number;
}

@Controller()
@ApiTags('Performance')
export class PerformanceController {
  constructor(private readonly performance: PerformanceService) {}

  @Public()
  @Post('performance/vitals')
  @ApiOperation({ summary: 'Record Core Web Vitals from storefront' })
  recordVitals(@Body() dto: WebVitalDto) {
    return this.performance.recordWebVital(dto.name, dto.value, dto.path);
  }

  @Public()
  @Post('performance/client-errors')
  @ApiOperation({ summary: 'Record a browser-side error from the storefront' })
  recordClientError(@Body() dto: ClientErrorDto, @Headers('user-agent') userAgent?: string) {
    return this.performance.recordClientError({
      message: dto.message,
      source: dto.source ?? 'window',
      path: dto.path,
      digest: dto.digest,
      stack: dto.stack,
      userAgent: userAgent?.slice(0, 255),
    });
  }

  @AdminOnly()
  @RequirePermissions('performance:read')
  @ApiBearerAuth()
  @Get('admin/performance/client-errors')
  @ApiOperation({ summary: 'Browser errors grouped by fingerprint (last 24h by default)' })
  clientErrors(@Query('hours') hours?: string, @Query('limit') limit?: string) {
    return this.performance.listClientErrors(
      Math.min(Math.max(Number(hours) || 24, 1), 24 * 30),
      Math.min(Math.max(Number(limit) || 50, 1), 200),
    );
  }

  @AdminOnly()
  @RequirePermissions('performance:read')
  @ApiBearerAuth()
  @Get('admin/performance/overview')
  overview() {
    return this.performance.getOverview();
  }

  @AdminOnly()
  @RequirePermissions('performance:read')
  @ApiBearerAuth()
  @Get('admin/performance/cache')
  cacheDashboard() {
    return this.performance.getCacheDashboard();
  }

  @AdminOnly()
  @RequirePermissions('performance:write')
  @ApiBearerAuth()
  @Post('admin/performance/cache/invalidate/:namespace')
  invalidateCache(
    @Param('namespace') namespace: CacheNamespace,
    @CurrentUser() user: JwtPayload,
  ) {
    if (!(namespace in CACHE_NAMESPACES)) {
      throw new BadRequestException(`Invalid namespace: ${namespace}`);
    }
    return this.performance.invalidateCache(namespace, user.sub);
  }

  @AdminOnly()
  @RequirePermissions('performance:write')
  @ApiBearerAuth()
  @Post('admin/performance/cache/invalidate-all')
  invalidateAll(@CurrentUser() user: JwtPayload) {
    return this.performance.invalidateAllCache(user.sub);
  }

  @AdminOnly()
  @RequirePermissions('performance:read')
  @ApiBearerAuth()
  @Get('admin/performance/queues')
  queues() {
    return this.performance.getQueueDashboard();
  }

  @AdminOnly()
  @RequirePermissions('performance:read')
  @ApiBearerAuth()
  @Get('admin/performance/dlq')
  dlq(@Query('limit') limit?: number) {
    return this.performance.getDlqOverview(limit ? Number(limit) : 10);
  }

  @AdminOnly()
  @RequirePermissions('performance:write')
  @ApiBearerAuth()
  @Post('admin/performance/queues/:name/retry-all')
  retryAllFailed(@Param('name') name: QueueName, @Query('limit') limit?: number) {
    this.assertQueueName(name);
    return this.performance.retryAllFailed(name, limit ? Number(limit) : 50);
  }

  @AdminOnly()
  @RequirePermissions('performance:write')
  @ApiBearerAuth()
  @Delete('admin/performance/queues/:name/failed/:jobId')
  removeFailedJob(@Param('name') name: QueueName, @Param('jobId') jobId: string) {
    this.assertQueueName(name);
    return this.performance.removeFailedJob(name, jobId);
  }

  @AdminOnly()
  @RequirePermissions('performance:write')
  @ApiBearerAuth()
  @Post('admin/performance/queues/:name/pause')
  pauseQueue(@Param('name') name: QueueName) {
    this.assertQueueName(name);
    return this.performance.pauseQueue(name);
  }

  @AdminOnly()
  @RequirePermissions('performance:write')
  @ApiBearerAuth()
  @Post('admin/performance/queues/:name/resume')
  resumeQueue(@Param('name') name: QueueName) {
    this.assertQueueName(name);
    return this.performance.resumeQueue(name);
  }

  @AdminOnly()
  @RequirePermissions('performance:read')
  @ApiBearerAuth()
  @Get('admin/performance/queues/:name/failed')
  failedJobs(
    @Param('name') name: QueueName,
    @Query('limit') limit?: number,
  ) {
    this.assertQueueName(name);
    return this.performance.getFailedJobs(name, limit ? Number(limit) : 20);
  }

  @AdminOnly()
  @RequirePermissions('performance:write')
  @ApiBearerAuth()
  @Post('admin/performance/queues/:name/retry/:jobId')
  retryJob(@Param('name') name: QueueName, @Param('jobId') jobId: string) {
    this.assertQueueName(name);
    return this.performance.retryJob(name, jobId);
  }

  private assertQueueName(name: QueueName) {
    if (!Object.values(QUEUE_NAMES).includes(name)) {
      throw new BadRequestException(`Invalid queue: ${name}`);
    }
  }

  @AdminOnly()
  @RequirePermissions('performance:read')
  @ApiBearerAuth()
  @Get('admin/performance/metrics')
  metrics(@Query('days') days?: number) {
    return this.performance.getMetrics(days ? Number(days) : 7);
  }

  @AdminOnly()
  @RequirePermissions('performance:read')
  @ApiBearerAuth()
  @Get('admin/performance/metrics/routes')
  topRoutes() {
    return this.performance.getTopRoutes();
  }

  @AdminOnly()
  @RequirePermissions('performance:read')
  @ApiBearerAuth()
  @Get('admin/performance/health')
  health() {
    return this.performance.getHealth();
  }

  @AdminOnly()
  @RequirePermissions('performance:read')
  @ApiBearerAuth()
  @Get('admin/performance/rate-limits')
  rateLimits() {
    return this.performance.getRateLimits();
  }

  @AdminOnly()
  @RequirePermissions('performance:write')
  @ApiBearerAuth()
  @Post('admin/performance/rate-limits')
  upsertRateLimit(@Body() dto: RateLimitDto) {
    return this.performance.upsertRateLimit(dto);
  }

  @AdminOnly()
  @RequirePermissions('performance:read')
  @ApiBearerAuth()
  @Get('admin/performance/benchmark')
  listBenchmarks() {
    return this.performance.listBenchmarks();
  }

  @AdminOnly()
  @RequirePermissions('performance:write')
  @ApiBearerAuth()
  @Post('admin/performance/benchmark')
  runBenchmark(@Body() dto: BenchmarkDto) {
    return this.performance.runBenchmark(dto.type, dto.target);
  }

  @AdminOnly()
  @RequirePermissions('performance:read')
  @ApiBearerAuth()
  @Get('admin/performance/analytics')
  analytics(@Query('days') days?: number) {
    const d = days ? Math.min(Number(days), 90) : 7;
    return this.performance.getAnalytics(d);
  }

  @AdminOnly()
  @RequirePermissions('performance:read')
  @ApiBearerAuth()
  @Get('admin/performance/budgets')
  budgets() {
    return this.performance.getBudgets();
  }

  @AdminOnly()
  @RequirePermissions('performance:read')
  @ApiBearerAuth()
  @Get('admin/performance/jobs')
  backgroundJobs() {
    return this.performance.getBackgroundJobs();
  }

  @AdminOnly()
  @RequirePermissions('performance:read')
  @ApiBearerAuth()
  @Get('admin/performance/observability')
  observability() {
    return this.performance.getObservability();
  }

  @AdminOnly()
  @RequirePermissions('performance:write')
  @ApiBearerAuth()
  @Post('admin/performance/observability/clear-errors')
  clearErrors() {
    return this.performance.clearErrors();
  }

  @AdminOnly()
  @RequirePermissions('performance:read')
  @ApiBearerAuth()
  @Get('admin/performance/capacity')
  capacity() {
    return this.performance.getCapacityPlan();
  }

  @AdminOnly()
  @RequirePermissions('performance:write')
  @ApiBearerAuth()
  @Post('admin/performance/load-test')
  loadTest(@Body() dto: LoadTestDto) {
    return this.performance.runLoadTest(dto.scenario, dto.concurrency, dto.iterations);
  }
}
