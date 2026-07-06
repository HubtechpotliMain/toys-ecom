import { Global, Injectable, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import { Queue, Worker, type JobsOptions } from 'bullmq';
import { AppConfigService } from '../config/config.service';
import { QUEUE_NAMES } from '../common/constants';
import { RedisService } from '../redis/redis.module';

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private readonly queues = new Map<QueueName, Queue>();
  private readonly workers: Worker[] = [];
  readonly enabled: boolean;

  constructor(
    private readonly config: AppConfigService,
    private readonly redis: RedisService,
  ) {
    this.enabled = !this.redis.usingMemoryFallback;
    if (!this.enabled) {
      this.logger.warn('Background queues disabled (Redis unavailable)');
      return;
    }

    for (const name of Object.values(QUEUE_NAMES)) {
      this.queues.set(
        name,
        new Queue(name, {
          connection: { url: config.redisUrl },
          defaultJobOptions: { removeOnComplete: true, removeOnFail: 100 },
        }),
      );
    }
  }

  getQueue(name: QueueName): Queue {
    const queue = this.queues.get(name);
    if (!queue) throw new Error(`Queue ${name} not found`);
    return queue;
  }

  async addJob<T extends Record<string, unknown>>(
    queueName: QueueName,
    jobName: string,
    data: T,
    opts?: JobsOptions,
  ) {
    if (!this.enabled) return null;
    return this.getQueue(queueName).add(jobName, data, opts);
  }

  registerWorker<T extends Record<string, unknown>>(
    queueName: QueueName,
    processor: (job: { name: string; data: T }) => Promise<void>,
    concurrency = 1,
  ) {
    if (!this.enabled) return null;
    const worker = new Worker(
      queueName,
      async (job) => processor({ name: job.name, data: job.data as T }),
      { connection: { url: this.config.redisUrl }, concurrency },
    );
    this.workers.push(worker);
    return worker;
  }

  async onModuleDestroy() {
    if (!this.enabled) return;
    await Promise.all([...this.workers.map((w) => w.close()), ...[...this.queues.values()].map((q) => q.close())]);
  }
}

@Global()
@Module({
  imports: [],
  providers: [QueueService],
  exports: [QueueService],
})
export class QueueModule {}
