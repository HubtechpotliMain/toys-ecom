import * as Application from 'expo-application';
import { Platform } from 'react-native';
import {
  APP_VERSION_HEADER,
  AUTH_TRANSPORT_HEADER,
  CLIENT_PLATFORM_HEADER,
  DEVICE_ID_HEADER,
} from '@repo/types';
import { env } from '@/core/config/env';

let cachedDeviceId: string | null = null;

/**
 * Stable per-install identifier. Never a secret: it only labels the session
 * in the account's device list and de-duplicates push tokens for one device.
 */
export async function getDeviceId(): Promise<string> {
  if (cachedDeviceId) return cachedDeviceId;
  try {
    const raw =
      Platform.OS === 'android'
        ? Application.getAndroidId()
        : await Application.getIosIdForVendorAsync();
    cachedDeviceId = (raw ?? 'unknown-device').replace(/[^0-9A-Za-z._:-]/g, '').slice(0, 128) || 'unknown-device';
  } catch {
    cachedDeviceId = 'unknown-device';
  }
  if (cachedDeviceId.length < 8) cachedDeviceId = `${cachedDeviceId}-${env.platform}-fallback`;
  return cachedDeviceId;
}

/** Headers every request carries. None of them is a security input on the server. */
export function baseHeaders(deviceId: string): Record<string, string> {
  return {
    Accept: 'application/json',
    [CLIENT_PLATFORM_HEADER]: env.platform,
    [APP_VERSION_HEADER]: `${env.appVersion}+${env.buildNumber}`,
    [DEVICE_ID_HEADER]: deviceId,
    'User-Agent': `KhilonaJunction/${env.appVersion} (${env.platform}; build ${env.buildNumber})`,
  };
}

/** Sent only on token-issuing calls: opts this session out of cookies (§6). */
export const BEARER_TRANSPORT_HEADERS: Record<string, string> = { [AUTH_TRANSPORT_HEADER]: 'bearer' };
