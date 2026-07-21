import { Injectable } from '@nestjs/common';
import { MarketingEventBusService } from './marketing-event-bus.service';
import type { MarketingEventPayload } from './marketing-event.types';

@Injectable()
export class MarketingEventPublisher {
  constructor(private readonly bus: MarketingEventBusService) {}

  emit(event: MarketingEventPayload) {
    return this.bus.emit(event);
  }

  publish(event: MarketingEventPayload) {
    return this.bus.publish(event);
  }
}
