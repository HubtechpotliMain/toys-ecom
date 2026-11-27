import { Global, Injectable, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import { Queue, Worker, type JobsOptions, type ConnectionOptions } from 'bullmq';
import Redis from 'ioredis';
import { AppConfigService } from '../config/config.service';
import { QUEUE_NAMES } from '../common/constants';
import { createBullMqConnection, RedisService } from '../redis/redis.module';

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

/** A registered job handler. Handlers ignore job names they do not own. */
type QueueProcessor = (job: { name: string; data: Record<string, unknown> }) => Promise<void>;

/**
 * Queues whose workers must run even on an instance configured to prioritise
 * serving HTTP. Everything else can be deferred to a dedicated worker process.
 *
 * This is deliberately *not* a list of which queues exist — every declared
 * queue is always created as a producer. Restricting which queues existed was
 * the previous design, and it meant `addJob` silently returned null for ten of
 * the fourteen queues, dropping media processing, webhooks, bulk operations,
 * product import, publish scheduling, analytics, CX, marketing, performance and
 * SEO jobs with no error at the call site.
 */
const CRITICAL_WORKER_SET = new Set<string>([
  QUEUE_NAMES.EMAIL,
  QUEUE_NAMES.PUSH,
  // Customer-facing: a shipment update must reach the customer even in critical mode.
  QUEUE_NAMES.SHIPMENT_NOTIFY,
  QUEUE_NAMES.SEARCH_SYNC,
  QUEUE_NAMES.AI,
]);

const ALL_QUEUES = Object.values(QUEUE_NAMES) as QueueName[];

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private readonly queues = new Map<QueueName, Queue>();
  private readonly workers: Worker[] = [];
  private producerConnection: Redis | null = null;
  private workerConnection: Redis | null = null;
  /** Queues this process will actually consume from. */
  private readonly workerQueues: Set<string>;
  private queuesReady = false;
  /**
   * Workers requested before Redis was available. Every consumer registers in
   * its own onModuleInit, which happens long before a later reconnect, so the
   * requests are kept and replayed on recovery. Without this a recovered
   * process would produce jobs nobody consumes.
   */
  private readonly pendingWorkers: Array<() => void> = [];
  /** Handlers per queue. Several services may share one queue and one worker. */
  private readonly handlers = new Map<QueueName, QueueProcessor[]>();
  private readonly workerByQueue = new Map<QueueName, Worker>();
  /** Whether this process consumes jobs, produces them, or both. */
  readonly role: 'api' | 'worker' | 'all';
  /** Always 0 or 1 each — never one connection per queue. */
  readonly bullmqConnections = { producer: 0, worker: 0 };

  constructor(
    private readonly config: AppConfigService,
    private readonly redis: RedisService,
  ) {
    this.role = this.config.queueRole;
    this.workerQueues =
      this.config.queueMode === 'critical' ? CRITICAL_WORKER_SET : new Set(ALL_QUEUES);

    if (!this.config.queueEnabled) {
      this.logger.warn('Background queues disabled (QUEUE_ENABLED=false)');
      return;
    }

    if (this.redis.usingMemoryFallback) {
      // Not a permanent verdict any more. RedisService keeps probing, and this
      // process wires BullMQ up the moment a real backend appears — previously
      // a Redis that was merely slow to start meant no background work at all
      // until someone noticed and restarted the service.
      this.logger.warn(
        'Background queues waiting for Redis — will start automatically once it is reachable.',
      );
      this.redis.onRecovered(() => this.startQueues());
      return;
    }

    this.startQueues();
  }

  /** True when jobs can actually be enqueued and consumed right now. */
  get enabled(): boolean {
    return this.queuesReady;
  }

  private startQueues() {
    if (this.queuesReady) return;

    // Producers are cheap, so every declared queue always gets one. A job
    // enqueued against a queue nobody is consuming yet is merely delayed; a job
    // enqueued against a queue that does not exist is lost.
    this.producerConnection = createBullMqConnection(this.config.redisUrl);
    this.bullmqConnections.producer = 1;
    for (const name of ALL_QUEUES) {
      this.queues.set(
        name,
        new Queue(name, {
          connection: this.producerConnection as unknown as ConnectionOptions,
          defaultJobOptions: {
            removeOnComplete: true,
            removeOnFail: 100,
            // Transient Redis/network blips should not lose a job that
            // represents real customer-visible work (an order email, an
            // invoice, a search reindex).
            attempts: 3,
            backoff: { type: 'exponential', delay: 2000 },
          },
        }),
      );
    }

    // Workers each hold a blocking Redis connection, so they are the part worth
    // gating. An `api`-role instance produces jobs but consumes none, leaving a
    // dedicated worker service to drain them.
    if (this.consumesJobs) {
      this.workerConnection = createBullMqConnection(this.config.redisUrl, true);
      this.bullmqConnections.worker = 1;
    }

    this.queuesReady = true;

    // Replay anything that asked for a worker while Redis was down.
    const deferred = this.pendingWorkers.splice(0);
    for (const start of deferred) start();

    this.logger.log(
      `BullMQ ready: role=${this.role}, ${this.queues.size} producer queues, ` +
        `${this.consumesJobs ? `${this.workerQueues.size} worker queue(s)` : 'no workers (api role)'}` +
        `${deferred.length ? `, ${deferred.length} deferred worker(s) started` : ''}`,
    );
  }

  /** True when this process should run BullMQ workers. */
  get consumesJobs() {
    return this.role !== 'api';
  }

  getQueue(name: QueueName): Queue {
    const queue = this.queues.get(name);
    if (!queue) throw new Error(`Queue ${name} not found or not enabled`);
    return queue;
  }

  async addJob<T extends Record<string, unknown>>(
    queueName: QueueName,
    jobName: string,
    data: T,
    opts?: JobsOptions,
  ) {
    if (!this.enabled || this.redis.isDegraded) {
      if (this.redis.circuitState === 'open') {
        this.logger.warn(`Skipping enqueue ${queueName}/${jobName} — Redis circuit OPEN`);
      }
      return null;
    }
    const queue = this.queues.get(queueName);
    if (!queue) {
      // Previously a silent `return null`. A caller that believes it queued
      // work and did not deserves to find out from the logs, not from a
      // customer asking where their email went.
      this.logger.error(
        `Cannot enqueue ${queueName}/${jobName} — no such queue. ` +
          `Add it to QUEUE_NAMES; the job has been dropped.`,
      );
      return null;
    }
    try {
      return await queue.add(jobName, data, opts);
    } catch (err) {
      this.logger.error(
        `Failed to enqueue ${queueName}/${jobName}: ${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    }
  }

  registerWorker<T extends Record<string, unknown>>(
    queueName: QueueName,
    processor: (job: { name: string; data: T }) => Promise<void>,
    concurrency = 1,
  ) {
    if (!this.consumesJobs) return null;
    if (!this.workerQueues.has(queueName)) {
      this.logger.log(`Worker for ${queueName} not started on this instance (QUEUE_MODE=critical)`);
      return null;
    }
    if (!this.enabled || !this.workerConnection) {
      // Redis is not up yet. Consumers register during their own module init,
      // which is over long before a reconnect, so remember the request instead
      // of dropping it — otherwise a recovered process produces jobs that
      // nothing on it will ever consume. Only queued when queues are wanted at
      // all; QUEUE_ENABLED=false leaves pendingWorkers empty and unreplayed.
      if (this.config.queueEnabled) {
        this.pendingWorkers.push(() => {
          this.registerWorker(queueName, processor, concurrency);
        });
      }
      return null;
    }
    // Two workers on one queue compete for all of its jobs, and BullMQ marks a
    // job completed when the handler that won it resolves — even if that
    // handler recognised none of the job's name and did nothing. The CX queue
    // had exactly that: one service handling `refresh-copurchase`/
    // `ai-score-batch`, another handling `process-event`/
    // `recommendation-rollup`, neither with a fallback branch. Roughly half of
    // every CX event and scheduled rollup was silently dropped with a success
    // status. Compose onto the existing worker instead: every handler sees
    // every job and ignores the names it does not own, which is what each of
    // them was already written to do.
    const existing = this.handlers.get(queueName);
    if (existing) {
      existing.push(processor as QueueProcessor);
      this.logger.log(
        `Additional handler registered on queue ${queueName} (${existing.length} total) — ` +
          `sharing one worker so no job is completed by a handler that ignored it.`,
      );
      return this.workerByQueue.get(queueName) ?? null;
    }

    const handlers: QueueProcessor[] = [processor as QueueProcessor];
    this.handlers.set(queueName, handlers);

    // A worker that cannot start is a degraded background pipeline, never a
    // reason for the storefront API to refuse to boot. MediaProcessingService
    // constructs its worker inline and had no guard of its own, so one bad
    // Redis option took the entire application down at startup with a
    // NestJS ExceptionHandler crash. Callers that already try/catch keep
    // working; the ones that don't are covered here.
    let worker: Worker;
    try {
      worker = new Worker(
        queueName,
        async (job) => {
          for (const handle of handlers) {
            await handle({ name: job.name, data: job.data as Record<string, unknown> });
          }
        },
        {
          connection: this.workerConnection as unknown as ConnectionOptions,
          concurrency: this.config.queueConcurrency ?? concurrency,
        },
      );
    } catch (err) {
      this.logger.error(
        `Worker for ${queueName} failed to start — jobs on this queue will not be consumed by ` +
          `this instance: ${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    }
    worker.on('error', (err) => {
      this.logger.warn(`Worker ${queueName} error: ${err.message}`);
    });
    worker.on('failed', (job, err) => {
      // A job exhausting its retries is a real failure that would otherwise
      // vanish into removeOnFail. Surface it so it reaches error tracking.
      this.logger.error(
        `Job ${queueName}/${job?.name ?? 'unknown'} failed after ${job?.attemptsMade ?? 0} attempt(s): ${err.message}`,
        err.stack,
      );
    });
    this.workers.push(worker);
    this.workerByQueue.set(queueName, worker);
    return worker;
  }

  async onModuleDestroy() {
    if (!this.enabled) return;
    // Workers first so in-flight jobs finish before their queues close.
    await Promise.allSettled(this.workers.map((w) => w.close()));
    await Promise.allSettled([...this.queues.values()].map((q) => q.close()));
    await Promise.allSettled([
      this.producerConnection?.quit(),
      this.workerConnection?.quit(),
    ]);
  }
}

@Global()
@Module({
  imports: [],
  providers: [QueueService],
  exports: [QueueService],
})
export class QueueModule {}
