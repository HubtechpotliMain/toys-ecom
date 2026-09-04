import { describe, expect, it, vi } from 'vitest';
import { QueueService } from '../src/queue/queue.module';
import { QUEUE_NAMES } from '../src/common/constants';

/**
 * Two services registering a worker on one queue used to lose jobs silently.
 *
 * BullMQ gives a job to exactly one worker and marks it completed when that
 * worker's handler resolves — whether or not the handler recognised the job.
 * The CX queue had two: `CxJobsService` handling `refresh-copurchase` and
 * `ai-score-batch`, `CxEventBusService` handling `process-event` and
 * `recommendation-rollup`, neither with a fallback branch. Whichever won a job
 * it did not own did nothing and resolved, so roughly half of all CX events and
 * scheduled rollups disappeared with a success status — the worst possible
 * failure mode, since a dropped job and a done job look identical afterwards.
 *
 * The queue now composes handlers onto one worker. Every handler sees every
 * job and skips the names it does not own, which is exactly what each was
 * already written to do.
 */

/**
 * A QueueService with its BullMQ setup bypassed. `registerWorker` is the unit
 * under test; the constructor's connection wiring is not, so the fields it
 * would populate are set directly.
 *
 * The real `new Worker(...)` is left in place and fails against the stub
 * connection, which is caught and logged by design. That is fine here: the
 * handler list is populated before the worker is constructed, and the handler
 * list is what decides whether a job reaches every service that wants it.
 */
function makeQueueService() {
  const service = Object.create(QueueService.prototype) as QueueService;

  Object.assign(service, {
    logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() },
    workers: [],
    handlers: new Map(),
    workerByQueue: new Map(),
    pendingWorkers: [],
    queuesReady: true,
    role: 'worker',
    workerQueues: new Set(Object.values(QUEUE_NAMES)),
    workerConnection: {},
    config: { queueEnabled: true, queueConcurrency: undefined },
  });

  return service;
}

describe('registerWorker with two services on one queue', () => {
  it('keeps one handler list per queue and gives both handlers every job', async () => {
    const service = makeQueueService();

    const jobsHandler = vi.fn(async (job: { name: string }) => {
      if (job.name === 'refresh-copurchase') return;
      if (job.name === 'ai-score-batch') return;
    });
    const busHandler = vi.fn(async (job: { name: string }) => {
      if (job.name === 'process-event') return;
      if (job.name === 'recommendation-rollup') return;
    });

    service.registerWorker(QUEUE_NAMES.CX, jobsHandler, 4);
    service.registerWorker(QUEUE_NAMES.CX, busHandler, 2);

    const handlers = (
      service as unknown as { handlers: Map<string, Array<(job: unknown) => Promise<void>>> }
    ).handlers.get(QUEUE_NAMES.CX);

    // One list per queue means one worker; two handlers on it means neither
    // service's jobs are at the mercy of which worker won the race.
    expect(handlers).toHaveLength(2);

    // Deliver a job each service owns; both handlers must see both.
    for (const handle of handlers ?? []) {
      await handle({ name: 'process-event', data: { eventId: 'e1' } });
      await handle({ name: 'refresh-copurchase', data: {} });
    }

    expect(busHandler).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'process-event' }),
    );
    expect(jobsHandler).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'refresh-copurchase' }),
    );
  });

  it('defers a registration made before Redis is up, and replays it', () => {
    const service = makeQueueService();
    Object.assign(service, { queuesReady: false, workerConnection: null });

    const handler = vi.fn(async () => {});
    expect(service.registerWorker(QUEUE_NAMES.EMAIL, handler)).toBeNull();

    const pending = (service as unknown as { pendingWorkers: Array<() => void> }).pendingWorkers;
    // Held, not dropped: a recovered process must not produce jobs that nothing
    // on it consumes.
    expect(pending).toHaveLength(1);

    Object.assign(service, { queuesReady: true, workerConnection: {} });
    pending[0]?.();

    const handlers = (
      service as unknown as { handlers: Map<string, unknown[]> }
    ).handlers.get(QUEUE_NAMES.EMAIL);
    expect(handlers).toHaveLength(1);
  });

  it('drops a registration entirely when queues are switched off', () => {
    const service = makeQueueService();
    Object.assign(service, {
      queuesReady: false,
      workerConnection: null,
      config: { queueEnabled: false, queueConcurrency: undefined },
    });

    service.registerWorker(QUEUE_NAMES.EMAIL, vi.fn(async () => {}));

    // QUEUE_ENABLED=false is a deliberate choice, not a wait for recovery.
    expect((service as unknown as { pendingWorkers: unknown[] }).pendingWorkers).toHaveLength(0);
  });

  it('registers no worker on an api-role instance', () => {
    const service = makeQueueService();
    Object.assign(service, { role: 'api' });

    expect(service.registerWorker(QUEUE_NAMES.EMAIL, vi.fn(async () => {}))).toBeNull();
    expect((service as unknown as { handlers: Map<string, unknown> }).handlers.size).toBe(0);
  });
});
