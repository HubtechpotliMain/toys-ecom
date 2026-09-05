import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { api } from '@/core/api/client';
import { getDeviceId } from '@/core/api/headers';
import { env } from '@/core/config/env';
import { kv } from '@/core/storage/mmkv';
import { logger } from '@/core/observability/logger';
import { analytics } from '@/core/analytics/analytics';
import type { DeviceRegistration } from '@/core/api/types';

const TOKEN_KEY = 'kj.push.token';
const REGISTERED_AT_KEY = 'kj.push.registeredAt';
const PROMPTED_KEY = 'kj.push.prompted';
const REREGISTER_AFTER_MS = 24 * 60 * 60 * 1000;

export const PUSH_CHANNELS = {
  orders: { id: 'orders', name: 'Order updates', importance: Notifications.AndroidImportance.HIGH },
  promotions: { id: 'promotions', name: 'Offers & recommendations', importance: Notifications.AndroidImportance.DEFAULT },
} as const;

/**
 * Device-side half of the push architecture (docs §10). Tokens are only ever
 * registered for a signed-in user, re-registered daily or when Expo rotates
 * them, and unregistered before logout so the next account on this phone
 * never receives the previous one's order updates.
 */
class PushNotifications {
  private tokenSubscription: { remove: () => void } | null = null;

  configure() {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    if (Platform.OS === 'android') {
      for (const ch of Object.values(PUSH_CHANNELS)) {
        void Notifications.setNotificationChannelAsync(ch.id, { name: ch.name, importance: ch.importance, lightColor: '#F97316' });
      }
    }
    this.tokenSubscription?.remove();
    this.tokenSubscription = Notifications.addPushTokenListener(() => void this.syncRegistration({ force: true }));
  }

  async permissionStatus(): Promise<'granted' | 'denied' | 'undetermined'> {
    const { status } = await Notifications.getPermissionsAsync();
    if (status === 'granted') return 'granted';
    if (status === 'denied') return 'denied';
    return 'undetermined';
  }

  hasPrompted() {
    return kv.getString(PROMPTED_KEY) === '1';
  }

  /** Ask for permission (call from a meaningful moment, never on first launch). */
  async requestPermission(): Promise<boolean> {
    kv.setString(PROMPTED_KEY, '1');
    const { status } = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: true, allowSound: true },
    });
    const granted = status === 'granted';
    analytics.track('push_permission', { granted });
    if (granted) await this.syncRegistration({ force: true });
    return granted;
  }

  private async getExpoToken(): Promise<string | null> {
    if (!Device.isDevice) return null;
    const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) {
      logger.warn('push.no_project_id', { note: 'Run `eas init` to enable push tokens' });
      return null;
    }
    try {
      const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
      return data;
    } catch (err) {
      logger.warn('push.token.failed', { err: String(err) });
      return null;
    }
  }

  /** Register/refresh the token for the signed-in user. Safe to call often. */
  async syncRegistration(opts: { force?: boolean } = {}) {
    if (!api.isAuthenticated) return;
    if ((await this.permissionStatus()) !== 'granted') return;
    const lastAt = Number(kv.getString(REGISTERED_AT_KEY) ?? 0);
    const token = await this.getExpoToken();
    if (!token) return;
    const previous = kv.getString(TOKEN_KEY);
    if (!opts.force && previous === token && Date.now() - lastAt < REREGISTER_AFTER_MS) return;
    const body: DeviceRegistration = {
      expoPushToken: token,
      platform: env.platform,
      deviceId: await getDeviceId(),
      appVersion: `${env.appVersion}+${env.buildNumber}`,
      locale: Intl.DateTimeFormat().resolvedOptions().locale,
    };
    try {
      await api.post('/notifications/devices', body, { retry: 'never', timeoutMs: 8_000 });
      kv.setString(TOKEN_KEY, token);
      kv.setString(REGISTERED_AT_KEY, String(Date.now()));
    } catch (err) {
      logger.warn('push.register.failed', { err: String(err) });
    }
  }

  /** Called before the session is cleared so the request still carries auth. */
  async unregister() {
    const token = kv.getString(TOKEN_KEY);
    kv.remove(TOKEN_KEY);
    kv.remove(REGISTERED_AT_KEY);
    if (!token || !api.isAuthenticated) return;
    await api.delete(`/notifications/devices/${encodeURIComponent(token)}`, { retry: 'never', timeoutMs: 6_000, noRefresh: true });
  }

  /** URL carried in the tap payload (docs §10: `data.url` is the absolute storefront URL). */
  urlFromResponse(response: Notifications.NotificationResponse | null): string | null {
    const data = response?.notification.request.content.data as { url?: unknown } | undefined;
    return typeof data?.url === 'string' ? data.url : null;
  }
}

export const pushNotifications = new PushNotifications();
