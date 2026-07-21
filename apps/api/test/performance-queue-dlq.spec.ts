import { describe, expect, it } from 'vitest';
import { QueueEngineService } from '../src/modules/performance/engines/queue-engine.service';

describe('Phase 17.4 — Queue DLQ engine', () => {
  it('serializes failed job payloads safely', () => {
    const engine = Object.create(QueueEngineService.prototype) as QueueEngineService;
    const serialized = (engine as unknown as {
      serializeFailedJob: (job: unknown) => { id: string; dataPreview: Record<string, unknown> };
    }).serializeFailedJob({
      id: '1',
      name: 'email:send',
      failedReason: 'SMTP timeout',
      timestamp: Date.now(),
      attemptsMade: 3,
      data: { to: 'a@b.com', body: 'x'.repeat(200), nested: { ok: true } },
    });

    expect(serialized.id).toBe('1');
    expect(serialized.dataPreview.to).toBe('a@b.com');
    expect(String(serialized.dataPreview.body)).toContain('…');
  });

  it('loads queue engine with pause/resume/retry-all methods', () => {
    expect(typeof QueueEngineService.prototype.pauseQueue).toBe('function');
    expect(typeof QueueEngineService.prototype.resumeQueue).toBe('function');
    expect(typeof QueueEngineService.prototype.retryAllFailed).toBe('function');
    expect(typeof QueueEngineService.prototype.getDlqOverview).toBe('function');
    expect(typeof QueueEngineService.prototype.removeFailedJob).toBe('function');
  });
});
