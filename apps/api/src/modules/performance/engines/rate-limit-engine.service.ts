import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../../../redis/redis.module';
import { PerformanceRepository } from '../performance.repository';
import { PERF_REDIS_PREFIX } from '../performance.constants';

@Injectable()
export class RateLimitEngineService {
  private readonly logger = new Logger(RateLimitEngineService.name);
  private rulesCache: { rules: Awaited<ReturnType<PerformanceRepository['listRateLimitRules']>>; expiresAt: number } | null =
    null;
  private static readonly RULES_CACHE_TTL_MS = 60_000;

  constructor(
    private readonly redis: RedisService,
    private readonly repo: PerformanceRepository,
  ) {}

  private async getRules() {
    const now = Date.now();
    if (this.rulesCache && this.rulesCache.expiresAt > now) {
      return this.rulesCache.rules;
    }
    const rules = await this.repo.listRateLimitRules();
    this.rulesCache = { rules, expiresAt: now + RateLimitEngineService.RULES_CACHE_TTL_MS };
    return rules;
  }

  async listRules() {
    return this.getRules();
  }

  async upsertRule(data: {
    name: string;
    path: string;
    method?: string;
    limit: number;
    windowSeconds: number;
  }) {
    const [rule] = await this.repo.upsertRateLimitRule(data);
    this.rulesCache = null;
    return rule;
  }

  /** Sliding window counter — returns { allowed, remaining, resetAt } */
  async checkLimit(
    ruleName: string,
    identifier: string,
    limit: number,
    windowSeconds: number,
  ) {
    // Fail-open when Redis circuit/quota/memory — never block login with Redis errors
    if (this.redis.isDegraded) {
      return {
        allowed: true,
        remaining: limit,
        current: 0,
        limit,
        windowSeconds,
      };
    }
    const key = `${PERF_REDIS_PREFIX}rl:${ruleName}:${identifier}`;
    const count = await this.redis.incr(key, windowSeconds);
    const allowed = count <= limit;
    return {
      allowed,
      remaining: Math.max(0, limit - count),
      current: count,
      limit,
      windowSeconds,
    };
  }

  async matchAndCheck(path: string, method: string, identifier: string) {
    const rules = await this.getRules();
    const matched = rules.find(
      (r) =>
        (r.method === '*' || r.method.toUpperCase() === method.toUpperCase()) &&
        (path.startsWith(r.path) || path.startsWith(r.path.replace(/^\/v1/, ''))),
    );
    if (!matched) return { allowed: true, matched: null };
    const result = await this.checkLimit(
      matched.name,
      identifier,
      matched.limit,
      matched.windowSeconds,
    );
    if (!result.allowed) {
      this.logger.warn(`Rate limit exceeded: ${matched.name} for ${identifier}`);
    }
    return { ...result, matched: matched.name };
  }
}
