import { BadRequestException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { QueueService } from '../../../queue/queue.module';
import { QUEUE_NAMES } from '../../../common/constants';
import { softModuleInit } from '../../../common/utils/soft-module-init';
import { AnalyticsRepository } from '../analytics.repository';
import {
  ANALYTICS_EVENT_CATALOG,
  MAX_BATCH_EVENTS,
  MAX_PROPERTIES_BYTES,
} from '../analytics.constants';
import { EventProcessorService } from '../engines/event-processor.service';
import { KpiRollupService } from '../engines/kpi-rollup.service';
import type { AnalyticsEventPayload, AnalyticsTrackResult } from './analytics-event.types';

@Injectable()
export class AnalyticsEventGatewayService implements OnModuleInit {
  private readonly logger = new Logger(AnalyticsEventGatewayService.name);
  private readonly catalog = new Set<string>(ANALYTICS_EVENT_CATALOG);

  constructor(
    private readonly repo: AnalyticsRepository,
    private readonly queue: QueueService,
    private readonly processor: EventProcessorService,
    private readonly rollup: KpiRollupService,
  ) {}

  async onModuleInit() {
    await softModuleInit(this.logger, 'AnalyticsEventGatewayService', () => {
      this.queue.registerWorker<{
        eventId?: string;
        date?: string;
        exportJobId?: string;
        days?: number;
      }>(
        QUEUE_NAMES.ANALYTICS,
        async (job) => {
          if (job.name === 'process-event' && job.data.eventId) {
            await this.processor.process(job.data.eventId);
          }
          if (job.name === 'kpi-rollup') {
            await this.rollup.runDaily(job.data.date);
          }
          if (job.name === 'export-report' && job.data.exportJobId) {
            await this.exportHandler?.(job.data.exportJobId);
          }
          if (job.name === 'evaluate-alerts') {
            await this.alertHandler?.();
          }
          if (job.name === 'incremental-aggregate') {
            await this.aggregationHandler?.(job.data.days ?? 7);
          }
        },
        4,
      );

      if (this.queue.enabled) {
        void this.queue.addJob(
          QUEUE_NAMES.ANALYTICS,
          'kpi-rollup',
          {},
          { repeat: { every: 24 * 3600 * 1000 } },
        );
      }
    });
  }

  /** Wired by ReportEngineService to avoid circular DI */
  private exportHandler?: (exportJobId: string) => Promise<void>;
  private alertHandler?: () => Promise<unknown>;
  private aggregationHandler?: (days: number) => Promise<unknown>;

  registerExportHandler(handler: (exportJobId: string) => Promise<void>) {
    this.exportHandler = handler;
  }

  registerAlertHandler(handler: () => Promise<unknown>) {
    this.alertHandler = handler;
  }

  registerAggregationHandler(handler: (days: number) => Promise<unknown>) {
    this.aggregationHandler = handler;
  }

  validateEventName(eventName: string) {
    if (!eventName || eventName.length > 100) {
      throw new BadRequestException('Invalid eventName');
    }
    if (eventName.startsWith('custom.')) return;
    if (!this.catalog.has(eventName)) {
      throw new BadRequestException(
        `Unknown eventName "${eventName}". Use catalog events or custom.* prefix.`,
      );
    }
  }

  async publish(event: AnalyticsEventPayload): Promise<AnalyticsTrackResult> {
    this.validateEventName(event.eventName);

    const properties = event.properties ?? {};
    const propsBytes = Buffer.byteLength(JSON.stringify(properties), 'utf8');
    if (propsBytes > MAX_PROPERTIES_BYTES) {
      throw new BadRequestException('Event properties exceed size limit');
    }

    if (event.idempotencyKey) {
      const existing = await this.repo.findByIdempotencyKey(event.idempotencyKey);
      if (existing) {
        return { id: existing.id, eventName: existing.eventName, duplicate: true };
      }
    }

    const occurredAt =
      event.occurredAt instanceof Date
        ? event.occurredAt
        : event.occurredAt
          ? new Date(event.occurredAt)
          : new Date();

    const [row] = await this.repo.insertEvent({
      eventName: event.eventName,
      userId: event.userId,
      sessionId: event.sessionId,
      anonymousId: event.anonymousId,
      brandId: event.brandId,
      sourceModule: event.sourceModule ?? 'api',
      idempotencyKey: event.idempotencyKey?.trim() || null,
      eventVersion: event.eventVersion ?? 1,
      metadata: properties,
      occurredAt,
    });

    if (!row) throw new BadRequestException('Failed to persist event');

    const enqueued = await this.queue.addJob(QUEUE_NAMES.ANALYTICS, 'process-event', {
      eventId: row.id,
    });

    // Local-dev fallback when Redis/queues are disabled
    if (!enqueued) {
      void this.processor.process(row.id).catch((err) => {
        this.logger.warn(`Inline process failed for ${row.id}: ${String(err)}`);
      });
    }

    return { id: row.id, eventName: row.eventName };
  }

  /** Fire-and-forget — safe for hot paths */
  emit(event: AnalyticsEventPayload) {
    void this.publish(event).catch((err) => {
      this.logger.warn(`Failed to publish ${event.eventName}: ${String(err)}`);
    });
  }

  async publishBatch(events: AnalyticsEventPayload[]): Promise<AnalyticsTrackResult[]> {
    if (!events.length) return [];
    if (events.length > MAX_BATCH_EVENTS) {
      throw new BadRequestException(`Batch size exceeds ${MAX_BATCH_EVENTS}`);
    }
    const results: AnalyticsTrackResult[] = [];
    for (const event of events) {
      results.push(await this.publish(event));
    }
    return results;
  }
}
