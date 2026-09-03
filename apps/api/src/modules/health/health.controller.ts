import { Controller, Get, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { hostname } from 'os';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { HealthService } from './health.service';
import { AppConfigService } from '../../config/config.service';
import { RedisService } from '../../redis/redis.module';
import { QueueService } from '../../queue/queue.module';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthService,
    private readonly config: AppConfigService,
    private readonly redis: RedisService,
    private readonly queues: QueueService,
  ) {}

  @Public()
  @Get('live')
  live() {
    return this.health.live();
  }

  @Public()
  @Get('ready')
  async ready(@Res({ passthrough: true }) res: Response) {
    const body = await this.health.check();
    if (body.status === 'offline') {
      res.status(503);
    }
    return body;
  }

  @Public()
  @Get()
  async check(@Res({ passthrough: true }) res: Response) {
    const body = await this.health.check();
    if (body.status === 'offline') {
      res.status(503);
    }
    return body;
  }

  /** AI provider/model readiness (does not call the remote API). */
  @Public()
  @Get('ai')
  aiHealth(@Res({ passthrough: true }) res: Response) {
    const geminiReady = Boolean(
      this.config.ai.geminiApiKey &&
        this.config.ai.geminiFastModel &&
        this.config.ai.geminiSmartModel,
    );
    const openaiReady = Boolean(this.config.ai.openaiApiKey && this.config.ai.openaiModel);
    const defaultProvider = this.config.ai.defaultProvider;
    const connected =
      (defaultProvider === 'gemini' && geminiReady) ||
      (defaultProvider === 'openai' && openaiReady) ||
      geminiReady ||
      openaiReady;

    if (!connected) {
      res.status(503);
    }

    return {
      provider: defaultProvider === 'openai' ? 'OpenAI' : 'Gemini',
      model:
        defaultProvider === 'openai' ? this.config.ai.openaiModel : this.config.ai.geminiSmartModel,
      fastModel: this.config.ai.geminiFastModel,
      smartModel: this.config.ai.geminiSmartModel,
      fallbackModel: this.config.ai.geminiFallbackModel,
      status: connected ? 'connected' : 'failed',
      routing: {
        fast: 'seo, product content, marketing, translation, media (~80–90%)',
        smart: 'shopping assistant, gift finder, support chat, NL search (~10–20%)',
      },
      gemini: {
        enabled: this.config.ai.geminiEnabled,
        fastModel: this.config.ai.geminiFastModel,
        smartModel: this.config.ai.geminiSmartModel,
        fallbackModel: this.config.ai.geminiFallbackModel,
        apiKey: this.config.ai.geminiEnabled ? 'set' : 'missing',
      },
      openai: {
        enabled: this.config.ai.openaiEnabled,
        model: this.config.ai.openaiModel,
        apiKey: this.config.ai.openaiEnabled ? 'set' : 'missing',
      },
    };
  }
}

@ApiTags('debug')
@Controller('debug')
export class DebugController {
  constructor(
    private readonly health: HealthService,
    private readonly config: AppConfigService,
    private readonly redis: RedisService,
    private readonly queues: QueueService,
  ) {}

  // Infra reconnaissance (DB/Redis/queue connection state, hostname, memory)
  // — admin-only, not public. Uptime probes should use /health/live instead.
  @AdminOnly()
  @RequirePermissions('ops:read')
  @Get('runtime')
  async runtime() {
    const check = await this.health.check();
    const mem = process.memoryUsage();
    return {
      uptime: check.uptime,
      port: this.config.apiPort,
      apiVersion: 'v1',
      apiUrl: this.config.apiUrl,
      nodeEnv: process.env.NODE_ENV ?? 'development',
      database: check.database,
      redis: check.redis,
      redisMemoryFallback: this.redis.usingMemoryFallback,
      meilisearch: check.meilisearch,
      queue: {
        enabled: this.queues.enabled,
        bullmqConnections: this.queues.bullmqConnections,
      },
      memory: { rss: mem.rss, heapUsed: mem.heapUsed, heapTotal: mem.heapTotal },
      hostname: hostname(),
      healthEndpoints: {
        live: '/v1/health/live',
        ready: '/v1/health/ready',
        full: '/v1/health',
        ai: '/v1/health/ai',
      },
      timestamp: new Date().toISOString(),
    };
  }
}
