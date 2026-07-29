import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { QueueService } from '../../../queue/queue.module';
import { QUEUE_NAMES } from '../../../common/constants';
import { softModuleInit } from '../../../common/utils/soft-module-init';
import { CxRepository } from '../cx.repository';
import { ProfileEngineService } from '../engines/profile-engine.service';
import { CxAnalyticsEngineService } from '../engines/cx-analytics-engine.service';
import type { CxEventPayload } from './cx-event.types';

@Injectable()
export class CxEventBusService implements OnModuleInit {
  private readonly logger = new Logger(CxEventBusService.name);

  constructor(
    private readonly repo: CxRepository,
    private readonly queue: QueueService,
    private readonly profiles: ProfileEngineService,
    private readonly analytics: CxAnalyticsEngineService,
  ) {}

  async onModuleInit() {
    await softModuleInit(this.logger, 'CxEventBusService', () => {
      this.queue.registerWorker<{ eventId?: string }>(
        QUEUE_NAMES.CX,
        async (job) => {
          if (job.name === 'process-event' && job.data.eventId) {
            await this.processEvent(job.data.eventId);
          }
          if (job.name === 'recommendation-rollup') {
            await this.analytics.rollupDaily();
          }
        },
        2,
      );

      // Daily rollup
      void this.queue.addJob(
        QUEUE_NAMES.CX,
        'recommendation-rollup',
        {},
        { repeat: { every: 24 * 3600 * 1000 }, jobId: 'cx-rec-rollup-daily' },
      );
    });
  }

  async publish(event: CxEventPayload) {
    const [row] = await this.repo.insertEvent({
      eventType: event.eventType,
      userId: event.userId ?? null,
      guestId: event.guestId ?? null,
      sessionId: event.sessionId ?? null,
      brandId: event.brandId ?? null,
      payload: event.payload ?? {},
    });

    await this.queue.addJob(QUEUE_NAMES.CX, 'process-event', { eventId: row!.id });
    return row;
  }

  emit(event: CxEventPayload) {
    void this.publish(event).catch((err) => {
      this.logger.warn(`Failed to publish ${event.eventType}: ${err}`);
    });
  }

  private async processEvent(eventId: string) {
    const [event] = await this.repo.findEventById(eventId);
    if (!event || event.processedAt) return;

    try {
      await this.profiles.applyEvent({
        eventType: event.eventType,
        userId: event.userId ?? undefined,
        guestId: event.guestId ?? undefined,
        sessionId: event.sessionId ?? undefined,
        brandId: event.brandId ?? undefined,
        payload: (event.payload ?? {}) as Record<string, unknown>,
      });
      await this.repo.markEventProcessed(eventId);
    } catch (err) {
      this.logger.error(`CX event processing failed for ${eventId}`, err);
    }
  }
}
