import { Injectable, Logger } from '@nestjs/common';
import type { ThrottlerStorage } from '@nestjs/throttler';
import type { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface';
import { RedisService } from '../../redis/redis.module';

/**
 * Rate limiting counted in Redis rather than per process.
 *
 * The default storage is an in-process Map, so the configured limit was really
 * the limit *per instance*: three API replicas let three times as much traffic
 * through, and the effective ceiling changed every time the service scaled.
 * That is the wrong direction for a control whose entire job is to hold under
 * load — the more instances brought up to survive a burst, the weaker it got.
 *
 * Counting centrally makes the number in `THROTTLE_LIMIT` mean what it says
 * regardless of replica count.
 *
 * Fails open. A rate limiter that returns 429 because its own backing store is
 * unavailable converts a Redis incident into a site outage, and RedisService
 * already falls back to a per-process store when Redis is unreachable — which
 * is exactly the old behaviour, so a degraded limiter is no worse than what
 * this replaces.
 */
@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
  private readonly logger = new Logger(RedisThrottlerStorage.name);

  constructor(private readonly redis: RedisService) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    // `ttl` and `blockDuration` arrive in milliseconds; the record's
    // `timeToExpire`/`timeToBlockExpire` are seconds, matching the built-in
    // storage, because the guard puts them straight into Retry-After.
    const ttlSeconds = Math.max(1, Math.ceil(ttl / 1000));
    const hitKey = `throttle:${throttlerName}:${key}`;

    try {
      const { count, ttlSeconds: remaining } = await this.redis.incrWithTtl(hitKey, ttlSeconds);
      const isBlocked = count > limit;

      // A separate block key would cost an extra round trip on every request
      // to answer a question the counter already answers: while the counter is
      // over the limit, the caller is blocked, and it clears when the window
      // expires. A distinct blockDuration is only honoured when configured.
      const blockSeconds =
        blockDuration > 0 ? Math.max(1, Math.ceil(blockDuration / 1000)) : remaining;

      return {
        totalHits: count,
        timeToExpire: remaining,
        isBlocked,
        timeToBlockExpire: isBlocked ? blockSeconds : 0,
      };
    } catch (err) {
      // Never turn a storage failure into a 429.
      this.logger.warn(
        `Rate limit counter unavailable, allowing request: ${err instanceof Error ? err.message : String(err)}`,
      );
      return { totalHits: 0, timeToExpire: ttlSeconds, isBlocked: false, timeToBlockExpire: 0 };
    }
  }
}
