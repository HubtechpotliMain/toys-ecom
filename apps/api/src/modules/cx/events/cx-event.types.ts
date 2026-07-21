import type { CxEventType } from '../cx.constants';

export interface CxEventPayload {
  eventType: CxEventType | string;
  userId?: string;
  guestId?: string;
  sessionId?: string;
  brandId?: string;
  payload?: Record<string, unknown>;
}

export interface CxIdentity {
  userId?: string;
  guestId?: string;
  sessionId?: string;
  brandId?: string;
}
