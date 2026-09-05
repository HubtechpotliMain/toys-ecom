import { describe, expect, it, vi } from 'vitest';
import { absoluteLink, pushPayloadFor } from '../src/modules/notifications/push-payload';
import { isExpoPushToken } from '../src/modules/notifications/device-tokens.service';
import { PushSenderService } from '../src/modules/notifications/push-sender.service';
import { TRANSACTIONAL_PUSH_TYPES } from '../src/modules/notifications/notification-dispatch.service';

describe('push payload', () => {
  it('turns an inbox path into the absolute storefront URL the app deep-links on', () => {
    expect(absoluteLink('https://www.khilonajunction.com', '/account/orders/abc')).toBe(
      'https://www.khilonajunction.com/account/orders/abc',
    );
    expect(absoluteLink('https://www.khilonajunction.com/', 'products/x')).toBe(
      'https://www.khilonajunction.com/products/x',
    );
    expect(absoluteLink('https://www.khilonajunction.com', 'https://other.example/x')).toBe('https://other.example/x');
    expect(absoluteLink('https://www.khilonajunction.com', null)).toBeNull();
  });

  it('routes transactional pushes to the high-priority orders channel', () => {
    const p = pushPayloadFor({
      type: 'order_shipped',
      title: 'Shipped',
      body: 'On its way',
      linkUrl: '/account/orders/1',
      notificationId: 'n1',
      webUrl: 'https://www.khilonajunction.com',
    });
    expect(p.channelId).toBe('orders');
    expect(p.priority).toBe('high');
    expect(p.data.url).toBe('https://www.khilonajunction.com/account/orders/1');
    expect(p.data.notificationId).toBe('n1');
  });

  it('routes promotional pushes to the promotions channel at default priority', () => {
    const p = pushPayloadFor({ type: 'offer', title: 'Sale', body: '20% off', linkUrl: '/collections/sale', notificationId: null, webUrl: 'https://www.khilonajunction.com' });
    expect(p.channelId).toBe('promotions');
    expect(p.priority).toBe('default');
  });
});

describe('device tokens', () => {
  it('accepts Expo push tokens and rejects anything else', () => {
    expect(isExpoPushToken('ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]')).toBe(true);
    expect(isExpoPushToken('ExpoPushToken[abcdefghij123]')).toBe(true);
    expect(isExpoPushToken('fcm-token-raw')).toBe(false);
    expect(isExpoPushToken('ExponentPushToken[]')).toBe(false);
    expect(isExpoPushToken("ExponentPushToken[abc'; drop table]")).toBe(false);
  });
});

describe('dispatch policy', () => {
  it('treats order/payment/shipping events as transactional', () => {
    for (const t of ['order_confirmed', 'payment_success', 'payment_failed', 'order_shipped', 'delivered', 'refund_processed']) {
      expect(TRANSACTIONAL_PUSH_TYPES.has(t)).toBe(true);
    }
    for (const t of ['offer', 'festival_offer', 'wishlist_reminder', 'price_drop']) {
      expect(TRANSACTIONAL_PUSH_TYPES.has(t)).toBe(false);
    }
  });
});

describe('PushSenderService quiet hours (IST)', () => {
  const sender = new PushSenderService({} as never, {} as never, {} as never, {} as never);

  const atIst = (hour: number) => new Date(Date.UTC(2026, 8, 5, hour - 5, -30, 0));

  it('sends promotions immediately during the day', () => {
    expect(sender.quietHoursDelayMs(atIst(10))).toBe(0);
    expect(sender.quietHoursDelayMs(atIst(21))).toBe(0);
  });

  it('delays promotions sent late at night until 08:00 IST', () => {
    const delay = sender.quietHoursDelayMs(atIst(23));
    expect(delay).toBeGreaterThan(8 * 3600_000);
    expect(delay).toBeLessThanOrEqual(9 * 3600_000);
  });

  it('delays promotions sent in the early morning until 08:00 IST', () => {
    const delay = sender.quietHoursDelayMs(atIst(6));
    expect(delay).toBeGreaterThan(1.5 * 3600_000);
    expect(delay).toBeLessThanOrEqual(2 * 3600_000);
  });

  it('classifies promotional types', () => {
    expect(sender.promotional('offer')).toBe(true);
    expect(sender.promotional('order_shipped')).toBe(false);
  });
});

describe('PushSenderService.send', () => {
  function build(row: Record<string, unknown> | null, targets: Array<{ expoPushToken: string; platform: string }>) {
    const updates: Array<Record<string, unknown>> = [];
    const db = {
      select: () => ({ from: () => ({ where: () => ({ limit: async () => (row ? [row] : []) }) }) }),
      update: () => ({ set: (v: Record<string, unknown>) => { updates.push(v); return { where: async () => undefined }; } }),
    };
    const queue = { addJob: vi.fn(async () => ({ id: 'job' })), registerWorker: vi.fn() };
    const devices = { listActiveForUser: vi.fn(async () => targets), revokeToken: vi.fn(async () => undefined) };
    const expo = {
      chunkPushNotifications: (m: unknown[]) => [m],
      sendPushNotificationsAsync: vi.fn(async (msgs: Array<{ to: string }>) =>
        msgs.map((m) => (m.to.includes('dead') ? { status: 'error', details: { error: 'DeviceNotRegistered' } } : { status: 'ok', id: `t-${m.to}` })),
      ),
      chunkPushNotificationReceiptIds: (ids: string[]) => [ids],
      getPushNotificationReceiptsAsync: vi.fn(async () => ({})),
    };
    const sender = new PushSenderService({ db } as never, queue as never, { webAppUrl: 'https://www.khilonajunction.com' } as never, devices as never);
    // Inject the SDK double instead of importing expo-server-sdk.
    (sender as unknown as { expo: unknown }).expo = expo;
    return { sender, updates, queue, devices, expo };
  }

  it('fans out to every active device, marks sent, schedules a receipt check and revokes dead tokens', async () => {
    const { sender, updates, queue, devices, expo } = build(
      { id: 'p1', userId: 'u1', title: 'T', body: 'B', status: 'pending', attempts: 0, data: { type: 'order_shipped', linkUrl: '/account/orders/1' } },
      [
        { expoPushToken: 'ExponentPushToken[live-1]', platform: 'android' },
        { expoPushToken: 'ExponentPushToken[dead-2]', platform: 'ios' },
      ],
    );
    await sender.send('p1');
    expect(expo.sendPushNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(devices.revokeToken).toHaveBeenCalledWith('ExponentPushToken[dead-2]', 'DeviceNotRegistered');
    expect(updates.some((u) => u['status'] === 'sent')).toBe(true);
    expect(queue.addJob).toHaveBeenCalledWith('push', 'receipts', expect.objectContaining({ kind: 'receipts', pushId: 'p1' }), expect.objectContaining({ delay: expect.any(Number) }));
  });

  it('skips when the user has no registered devices', async () => {
    const { sender, updates, expo } = build(
      { id: 'p2', userId: 'u1', title: 'T', body: 'B', status: 'pending', attempts: 0, data: { type: 'order_shipped' } },
      [],
    );
    await sender.send('p2');
    expect(expo.sendPushNotificationsAsync).not.toHaveBeenCalled();
    expect(updates.some((u) => u['status'] === 'skipped' && u['lastError'] === 'no_devices')).toBe(true);
  });

  it('is a no-op for an already-sent row (idempotent on retry)', async () => {
    const { sender, expo } = build(
      { id: 'p3', userId: 'u1', title: 'T', body: 'B', status: 'sent', attempts: 1, data: { type: 'order_shipped' } },
      [{ expoPushToken: 'ExponentPushToken[live-1]', platform: 'android' }],
    );
    await sender.send('p3');
    expect(expo.sendPushNotificationsAsync).not.toHaveBeenCalled();
  });
});
