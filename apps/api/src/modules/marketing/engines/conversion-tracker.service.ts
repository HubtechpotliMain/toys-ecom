import { Injectable } from '@nestjs/common';
import { MarketingRepository } from '../marketing.repository';
import type { ConversionEvent } from '../events/marketing-event.types';

@Injectable()
export class ConversionTrackerService {
  constructor(private readonly repo: MarketingRepository) {}

  async track(event: ConversionEvent) {
    await this.repo.recordConversion({
      eventType: event.eventType,
      userId: event.userId ?? null,
      campaignId: event.campaignId ?? null,
      abTestId: event.abTestId ?? null,
      variantId: event.variantId ?? null,
      revenue: event.revenue ?? '0',
      metadata: event.metadata ?? {},
    });
  }

  async getConversionSummary(days = 30) {
    return this.repo.getConversionSummary(days);
  }
}
