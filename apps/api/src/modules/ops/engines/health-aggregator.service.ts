import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { createDatabase } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import { RedisService } from '../../../redis/redis.module';
import { OpsRepository } from '../ops.repository';
import { HEALTH_CHECK_KEYS, overallFromChecks } from '../ops.constants';

@Injectable()
export class HealthAggregatorService {
  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly redis: RedisService,
    private readonly repo: OpsRepository,
  ) {}

  async probe(environment = process.env.OPS_ENVIRONMENT || 'local') {
    const started = Date.now();
    const checks: Record<string, string> = Object.fromEntries(
      HEALTH_CHECK_KEYS.map((k) => [k, 'unknown']),
    );
    const meiliHost = process.env.MEILISEARCH_HOST;

    checks.backend = 'ok';

    try {
      await this.drizzle.db.execute(sql`SELECT 1`);
      checks.database = 'ok';
    } catch {
      checks.database = 'error';
    }

    try {
      await this.redis.client.ping();
      checks.redis = 'ok';
      checks.queue = 'ok';
    } catch {
      checks.redis = 'error';
      checks.queue = 'degraded';
    }

    if (meiliHost) {
      try {
        const res = await fetch(`${meiliHost.replace(/\/$/, '')}/health`, {
          signal: AbortSignal.timeout(3000),
        });
        checks.search = res.ok ? 'ok' : 'degraded';
      } catch {
        checks.search = 'degraded';
      }
    } else {
      checks.search = 'unknown';
    }

    checks.ai = process.env.OPENAI_API_KEY || process.env.AI_ALLOW_STUB === '1' ? 'ok' : 'unknown';
    checks.storage = process.env.R2_BUCKET_NAME ? 'ok' : 'unknown';
    checks.email = process.env.RESEND_API_KEY ? 'ok' : 'unknown';
    checks.sms = 'unknown';
    checks.frontend = process.env.WEB_APP_URL || process.env.CORS_ORIGINS ? 'ok' : 'unknown';

    const overallStatus = overallFromChecks(checks);
    const latencyMs = Date.now() - started;

    try {
      await this.repo.saveHealthSnapshot({
        environment,
        overallStatus,
        checks,
        latencyMs,
      });
    } catch {
      /* DB may be down — still return probe */
    }

    return {
      status: overallStatus,
      environment,
      timestamp: new Date().toISOString(),
      latencyMs,
      checks,
      slo: { availabilityTarget: 99.9 },
    };
  }
}
