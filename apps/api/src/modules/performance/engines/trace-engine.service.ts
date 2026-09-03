import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { getRequestId } from '../../../common/observability/request-context';
import { RedisService } from '../../../redis/redis.module';
import { PERF_REDIS_PREFIX } from '../performance.constants';

export type TraceSpan = {
  spanId: string;
  requestId: string;
  name: string;
  durationMs: number;
  status: 'ok' | 'error';
  route?: string;
  method?: string;
  timestamp: string;
};

/** Phase 17.5 — lightweight distributed tracing (in-process + Redis ring) */
@Injectable()
export class TraceEngineService {
  private readonly memory: TraceSpan[] = [];
  private readonly maxMemory = 300;

  constructor(private readonly redis: RedisService) {}

  startSpan(name: string) {
    const spanId = randomUUID().slice(0, 12);
    const started = Date.now();
    const requestId = getRequestId() ?? 'local';
    return {
      spanId,
      requestId,
      end: async (opts?: {
        status?: 'ok' | 'error';
        route?: string;
        method?: string;
      }) => {
        const span: TraceSpan = {
          spanId,
          requestId,
          name,
          durationMs: Date.now() - started,
          status: opts?.status ?? 'ok',
          route: opts?.route,
          method: opts?.method,
          timestamp: new Date().toISOString(),
        };
        this.memory.unshift(span);
        if (this.memory.length > this.maxMemory) this.memory.length = this.maxMemory;
        // Deliberately no Redis write here. This ran on every HTTP request and
        // wrote `perf:trace:last` — a key whose only reader was `listRecent`,
        // which reads the in-memory ring above and never touched Redis at all.
        // It was a round-trip per request in exchange for nothing.
        return span;
      },
    };
  }

  listRecent(limit = 50) {
    return this.memory.slice(0, limit);
  }

  getSummary() {
    const spans = this.memory;
    if (!spans.length) {
      return { count: 0, errorRate: 0, avgMs: 0, p95Ms: 0 };
    }
    const durations = spans.map((s) => s.durationMs).sort((a, b) => a - b);
    const errors = spans.filter((s) => s.status === 'error').length;
    const p95 = durations[Math.ceil(0.95 * durations.length) - 1] ?? 0;
    const avg = durations.reduce((a, b) => a + b, 0) / durations.length;
    return {
      count: spans.length,
      errorRate: Math.round((errors / spans.length) * 10000) / 100,
      avgMs: Math.round(avg * 100) / 100,
      p95Ms: p95,
    };
  }
}
