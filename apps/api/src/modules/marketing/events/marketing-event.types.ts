export type MarketingEventType =
  | 'customer.registered'
  | 'order.placed'
  | 'order.delivered'
  | 'cart.abandoned'
  | 'cart.updated'
  | 'wishlist.updated'
  | 'customer.birthday'
  | 'product.low_stock'
  | 'product.back_in_stock'
  | 'product.price_drop'
  | 'coupon.applied'
  | 'referral.completed'
  | 'campaign.sent'
  | 'campaign.converted';

export interface MarketingEventPayload {
  eventType: MarketingEventType;
  userId?: string;
  payload: Record<string, unknown>;
}

export interface AutomationStepConfig {
  channels?: Array<'email' | 'sms' | 'push' | 'in_app'>;
  title?: string;
  message?: string;
  emailSubject?: string;
  emailBody?: string;
  smsMessage?: string;
  segmentSlug?: string;
  couponCode?: string;
  linkUrl?: string;
  delayMinutes?: number;
}

export interface ConversionEvent {
  userId?: string;
  campaignId?: string;
  abTestId?: string;
  variantId?: string;
  eventType: string;
  revenue?: string;
  metadata?: Record<string, unknown>;
}
