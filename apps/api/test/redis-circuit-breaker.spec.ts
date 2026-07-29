import { describe, it, expect } from 'vitest';
import { RedisCircuitBreaker, isQuotaError, isRedisFailure } from '../src/redis/redis-circuit-breaker';

describe('RedisCircuitBreaker', () => {
  it('opens after 5 consecutive failures', () => {
    const c = new RedisCircuitBreaker();
    for (let i = 0; i < 4; i++) {
      c.recordFailure(new Error('ETIMEDOUT'));
      expect(c.getStatus()).toBe('closed');
    }
    c.recordFailure(new Error('ERR max requests limit exceeded'));
    expect(c.getStatus()).toBe('open');
    expect(c.isOpen()).toBe(true);
    expect(c.getQuotaExceeded()).toBe(true);
  });

  it('resets on success', () => {
    const c = new RedisCircuitBreaker();
    c.recordFailure(new Error('ECONNRESET'));
    c.recordFailure(new Error('ECONNRESET'));
    c.recordSuccess();
    expect(c.getStatus()).toBe('closed');
    c.recordFailure(new Error('ECONNRESET'));
    expect(c.getStatus()).toBe('closed');
  });

  it('detects quota and connection errors', () => {
    expect(isQuotaError(new Error('ERR max requests limit exceeded'))).toBe(true);
    expect(isRedisFailure(new Error('ECONNREFUSED'))).toBe(true);
  });
});
