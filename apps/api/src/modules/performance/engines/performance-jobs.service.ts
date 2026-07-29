import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { QUEUE_NAMES } from '../../../common/constants';
import { softModuleInit } from '../../../common/utils/soft-module-init';
import { QueueService } from '../../../queue/queue.module';
import { MetricsEngineService } from './metrics-engine.service';
import { PERF_SNAPSHOT_INTERVAL_MS } from '../performance.constants';

@Injectable()
export class PerformanceJobsService implements OnModuleInit {
  private readonly logger = new Logger(PerformanceJobsService.name);

  constructor(
    private readonly queue: QueueService,
    private readonly metrics: MetricsEngineService,
  ) {}

  async onModuleInit() {
    await softModuleInit(this.logger, 'PerformanceJobsService', () => {
      if (!this.queue.enabled) return;
      this.queue.registerWorker(
        QUEUE_NAMES.PERFORMANCE,
        async (job) => {
          if (job.name === 'persist-snapshots') {
            await this.metrics.persistSnapshots();
          }
        },
        1,
      );
      void this.queue.addJob(
        QUEUE_NAMES.PERFORMANCE,
        'persist-snapshots',
        {},
        { repeat: { every: PERF_SNAPSHOT_INTERVAL_MS } },
      );
      this.logger.log('Performance snapshot job scheduled');
    });
  }
}
