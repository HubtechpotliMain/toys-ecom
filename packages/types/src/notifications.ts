import { z } from 'zod';

export const NOTIFICATION_TYPES = [
  'order_confirmed',
  'payment_success',
  'payment_failed',
  'order_packed',
  'order_shipped',
  'out_for_delivery',
  'delivered',
  'return_approved',
  'refund_processed',
  'refund_completed',
  'price_drop',
  'back_in_stock',
  'coupon_received',
  'offer',
  'wishlist_reminder',
  'account_security',
  'password_changed',
  'new_feature',
  'festival_offer',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: NotificationType | string;
  linkUrl: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationListMeta {
  page: number;
  limit: number;
  total: number;
  unreadCount: number;
  hasMore: boolean;
}

export interface NotificationListResponse {
  data: NotificationItem[];
  meta: NotificationListMeta;
}

export type NotificationGroupLabel = 'today' | 'yesterday' | 'earlier';

export interface NotificationGroup {
  label: NotificationGroupLabel;
  items: NotificationItem[];
}

export const notificationListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  type: z.string().optional(),
  search: z.string().max(100).optional(),
});

export type NotificationListQuery = z.infer<typeof notificationListQuerySchema>;
