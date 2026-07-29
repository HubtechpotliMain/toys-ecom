import { Global, Injectable, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import { Queue, Worker, type JobsOptions, type ConnectionOptions } from 'bullmq';
import Redis from 'ioredis';
import { AppConfigService } from '../config/config.service';
import { QUEUE_NAMES } from '../common/constants';
import { createBullMqConnection, RedisService } from '../redis/redis.module';

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

/** Default critical queues when QUEUE_ENABLED is selective — still share 2 connections. */
const DEFAULT_QUEUE_SET = new Set<string>([
  QUEUE_NAMES.EMAIL,
  QUEUE_NAMES.SEARCH_SYNC,
  QUEUE_NAMES.AI,
]);

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private readonly queues = new Map<QueueName, Queue>();
  private readonly workers: Worker[] = [];
  private producerConnection: Redis | null = null;
  private workerConnection: Redis | null = null;
  readonly enabled: boolean;
  /** Always 0 or 1 — never one connection per queue. */
  readonly bullmqConnections = { producer: 0, worker: 0 };

  constructor(
    private readonly config: AppConfigService,
    private readonly redis: RedisService,
  ) {
    const queuesWanted = this.config.queueEnabled && !this.redis.usingMemoryFallback;
    this.enabled = queuesWanted;

    if (!this.enabled) {
      this.logger.warn('Background queues disabled (Redis unavailable or QUEUE_ENABLED=false)');
      return;
    }

    // REQUIRE exactly two shared connections for all Queues / Workers.
    this.producerConnection = createBullMqConnection(this.config.redisUrl);
    this.workerConnection = createBullMqConnection(this.config.redisUrl);
    this.bullmqConnections.producer = 1;
    this.bullmqConnections.worker = 1;

    const names = this.resolveQueueNames();
    for (const name of names) {
      this.queues.set(
        name,
        new Queue(name, {
          connection: this.producerConnection as unknown as ConnectionOptions,
          defaultJobOptions: { removeOnComplete: true, removeOnFail: 100 },
        }),
      );
    }
    this.logger.log(
      `BullMQ ready: ${names.length} queues on 2 shared Redis connections (producer+worker)`,
    );
  }

  private resolveQueueNames(): QueueName[] {
    const all = Object.values(QUEUE_NAMES) as QueueName[];
    if (this.config.queueMode === 'all') return all;
    return all.filter((n) => DEFAULT_QUEUE_SET.has(n));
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
    if (!queue) return null;
    try {
      return await queue.add(jobName, data, opts);
    } catch (err) {
      this.logger.warn(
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
    if (!this.enabled || !this.workerConnection) return null;
    if (!this.queues.has(queueName)) {
      this.logger.warn(`Worker skipped for disabled queue ${queueName}`);
      return null;
    }
    const worker = new Worker(
      queueName,
      async (job) => processor({ name: job.name, data: job.data as T }),
      {
        connection: this.workerConnection as unknown as ConnectionOptions,
        concurrency,
      },
    );
    worker.on('error', (err) => {
      this.logger.warn(`Worker ${queueName} error: ${err.message}`);
    });
    this.workers.push(worker);
    return worker;
  }

  async onModuleDestroy() {
    if (!this.enabled) return;
    await Promise.allSettled([
      ...this.workers.map((w) => w.close()),
      ...[...this.queues.values()].map((q) => q.close()),
    ]);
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
