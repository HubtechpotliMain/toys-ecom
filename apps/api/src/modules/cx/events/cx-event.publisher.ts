import { Injectable } from '@nestjs/common';
import { CxEventBusService } from './cx-event-bus.service';
import type { CxEventPayload } from './cx-event.types';

/** Cross-module facade — domain services emit CX events here */
@Injectable()
export class CxEventPublisher {
  constructor(private readonly bus: CxEventBusService) {}

  emit(event: CxEventPayload) {
    return this.bus.emit(event);
  }

  publish(event: CxEventPayload) {
    return this.bus.publish(event);
  }
}
