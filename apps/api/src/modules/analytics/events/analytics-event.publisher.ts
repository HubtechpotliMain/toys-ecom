import { Injectable } from '@nestjs/common';
import { AnalyticsEventGatewayService } from './analytics-event-gateway.service';
import type { AnalyticsEventPayload } from './analytics-event.types';

/** Cross-module facade — domain services emit here, never write BI tables directly */
@Injectable()
export class AnalyticsEventPublisher {
  constructor(private readonly gateway: AnalyticsEventGatewayService) {}

  emit(event: AnalyticsEventPayload) {
    return this.gateway.emit(event);
  }

  publish(event: AnalyticsEventPayload) {
    return this.gateway.publish(event);
  }

  publishBatch(events: AnalyticsEventPayload[]) {
    return this.gateway.publishBatch(events);
  }
}
