import { Controller, Get, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { hostname } from 'os';
import { Public } from '../../common/decorators';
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

  @Public()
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
      },
      timestamp: new Date().toISOString(),
    };
  }
}
