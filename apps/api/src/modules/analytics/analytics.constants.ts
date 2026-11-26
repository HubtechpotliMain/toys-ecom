/** Document 015 — Analytics Platform constants (Phase 15.1) */

export const ANALYTICS_EVENT_CATALOG = [
  'customer.registered',
  'customer.login',
  'product.viewed',
  'category.viewed',
  'search.performed',
  'search.clicked',
  'search.suggestion_selected',
  'search.correction_accepted',
  'search.add_to_cart',
  'search.purchase',
  'cart.item_added',
  'wishlist.added',
  'checkout.started',
  'coupon.applied',
  'order.placed',
  'order.paid',
  'order.delivered',
  'return.requested',
  'refund.issued',
  'product.reviewed',
  'banner.clicked',
  'campaign.opened',
  'campaign.clicked',
  'blog.viewed',
  'cms.page_viewed',
  'ai.request_completed',
  'inventory.low_stock',
  // First-party discovery measurement (Nov 2026). Sent by the storefront in
  // batches; they carry ids, positions and counts only, never the words a
  // shopper typed (a search is referred to by its `searchId`).
  'session.started',
  'list.impression',
  'list.click',
  'nav.back_restore',
  'search.viewed',
  'search.recovery_click',
] as const;

export type AnalyticsCatalogEvent = (typeof ANALYTICS_EVENT_CATALOG)[number];

export const ANALYTICS_SOURCE_MODULES = [
  'web',
  'api',
  'admin',
  'orders',
  'marketing',
  'search',
  'seo',
  'cms',
  'ai',
  'wms',
  'catalog',
  'auth',
  'system',
] as const;

export type AnalyticsSourceModule = (typeof ANALYTICS_SOURCE_MODULES)[number];

/** Funnel mapping for conversion_funnels rollups */
export const FUNNEL_STEP_BY_EVENT: Record<string, { funnel: string; step: string }> = {
  'product.viewed': { funnel: 'purchase', step: 'view' },
  'cart.item_added': { funnel: 'purchase', step: 'cart' },
  'checkout.started': { funnel: 'purchase', step: 'checkout' },
  'order.placed': { funnel: 'purchase', step: 'order' },
  'order.paid': { funnel: 'purchase', step: 'paid' },
};

export const MAX_BATCH_EVENTS = 50;
export const MAX_PROPERTIES_BYTES = 16_384;

/** Alert threshold comparison (shared by AlertEngine + tests) */
export function compareAlertThreshold(op: string, value: number, threshold: number): boolean {
  switch (op) {
    case 'gt':
      return value > threshold;
    case 'gte':
      return value >= threshold;
    case 'lt':
      return value < threshold;
    case 'lte':
      return value <= threshold;
    case 'eq':
      return value === threshold;
    default:
      return false;
  }
}
