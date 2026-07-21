import type { AnalyticsSourceModule } from '../analytics.constants';

export interface AnalyticsEventPayload {
  eventName: string;
  userId?: string | null;
  sessionId?: string | null;
  anonymousId?: string | null;
  brandId?: string | null;
  sourceModule?: AnalyticsSourceModule | string;
  idempotencyKey?: string | null;
  eventVersion?: number;
  properties?: Record<string, unknown>;
  occurredAt?: Date | string;
}

export interface AnalyticsTrackResult {
  id: string;
  eventName: string;
  duplicate?: boolean;
}
