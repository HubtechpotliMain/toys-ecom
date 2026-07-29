import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { QueueService } from '../../../queue/queue.module';
import { QUEUE_NAMES } from '../../../common/constants';
import { softModuleInit } from '../../../common/utils/soft-module-init';
import { MarketingRepository } from '../marketing.repository';
import { AutomationEngineService } from '../engines/automation-engine.service';
import { MarketingAnalyticsService } from '../engines/marketing-analytics.service';
import type { MarketingEventPayload } from './marketing-event.types';

@Injectable()
export class MarketingEventBusService implements OnModuleInit {
  private readonly logger = new Logger(MarketingEventBusService.name);

  constructor(
    private readonly repo: MarketingRepository,
    private readonly queue: QueueService,
    private readonly automation: AutomationEngineService,
    private readonly analytics: MarketingAnalyticsService,
  ) {}

  async onModuleInit() {
    await softModuleInit(this.logger, 'MarketingEventBusService', () => {
      this.queue.registerWorker<{ eventId?: string; cartId?: string; userId?: string }>(
        QUEUE_NAMES.MARKETING,
        async (job) => {
          if (job.name === 'process-event' && job.data.eventId) {
            await this.processEvent(job.data.eventId);
          }
          if (job.name === 'check-cart-abandonment') {
            await this.automation.handleCartAbandonmentCheck(job.data as never);
          }
          if (job.name === 'analytics-rollup') {
            await this.analytics.rollupDaily();
          }
        },
        2,
      );
    });
  }

  /** Publish event to DB and queue async processing */
  async publish(event: MarketingEventPayload) {
    const [row] = await this.repo.insertEvent({
      eventType: event.eventType,
      userId: event.userId ?? null,
      payload: event.payload,
    });

    await this.queue.addJob(QUEUE_NAMES.MARKETING, 'process-event', { eventId: row!.id });
    return row;
  }

  /** Fire-and-forget publish — safe for hot paths */
  emit(event: MarketingEventPayload) {
    void this.publish(event).catch((err) => {
      this.logger.warn(`Failed to publish ${event.eventType}: ${err}`);
    });
  }

  /** Schedule cart abandonment check after inactivity window */
  scheduleCartAbandonmentCheck(cartId: string, userId?: string, delayMs = 3600000) {
    void this.queue.addJob(
      QUEUE_NAMES.MARKETING,
      'check-cart-abandonment',
      { cartId, userId },
      { delay: delayMs, jobId: `cart-abandon-${cartId}` },
    );
  }

  private async processEvent(eventId: string) {
    const event = await this.repo.findEventById(eventId);
    if (!event || event.processedAt) return;

    try {
      await this.automation.processEvent({
        id: event.id,
        eventType: event.eventType,
        userId: event.userId,
        payload: (event.payload ?? {}) as Record<string, unknown>,
      });
      await this.repo.markEventProcessed(eventId);
    } catch (err) {
      this.logger.error(`Event processing failed for ${eventId}`, err);
    }
  }
}
