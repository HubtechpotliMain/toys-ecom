import { Injectable } from '@nestjs/common';
import { getRequestId } from '../../../common/observability/request-context';

export type TrackedError = {
  id: string;
  timestamp: string;
  requestId?: string;
  status: number;
  code: string;
  message: string;
  path?: string;
  method?: string;
  stack?: string;
};

/** Phase 17.5 — in-process error tracking (Sentry-ready ring buffer) */
@Injectable()
export class ErrorTrackerService {
  private readonly errors: TrackedError[] = [];
  private readonly maxErrors = 200;
  private total = 0;

  track(input: {
    status: number;
    code: string;
    message: string;
    path?: string;
    method?: string;
    stack?: string;
  }) {
    this.total += 1;
    const entry: TrackedError = {
      id: `err_${Date.now()}_${this.total}`,
      timestamp: new Date().toISOString(),
      requestId: getRequestId(),
      ...input,
    };
    this.errors.unshift(entry);
    if (this.errors.length > this.maxErrors) this.errors.length = this.maxErrors;
    return entry;
  }

  list(limit = 50) {
    return this.errors.slice(0, limit);
  }

  summary() {
    const byStatus: Record<string, number> = {};
    for (const e of this.errors) {
      const key = String(e.status);
      byStatus[key] = (byStatus[key] ?? 0) + 1;
    }
    const last5xx = this.errors.filter((e) => e.status >= 500).length;
    return {
      totalTracked: this.total,
      bufferSize: this.errors.length,
      last5xxInBuffer: last5xx,
      byStatus,
      recent: this.errors.slice(0, 10),
    };
  }

  clear() {
    this.errors.length = 0;
    return { cleared: true };
  }
}
