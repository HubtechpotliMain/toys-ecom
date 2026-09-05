import Constants from 'expo-constants';
import { Platform } from 'react-native';

export type AppEnv = 'development' | 'staging' | 'production';

interface Extra {
  appEnv?: AppEnv;
  buildNumber?: number;
  apiUrl?: string;
  webUrl?: string;
  sentryDsn?: string;
  r2Hostname?: string;
  googleIosClientId?: string;
  googleAndroidClientId?: string;
  googleWebClientId?: string;
}

const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

function required(name: keyof Extra, value: string | undefined): string {
  if (!value) {
    // Fail loudly at startup rather than sending traffic to a default host.
    throw new Error(`Missing app configuration: ${String(name)}. Check app.config.ts / eas.json.`);
  }
  return value.replace(/\/$/, '');
}

/**
 * Typed, validated public configuration. Only values that are safe to ship
 * inside the bundle exist here (docs/mobile/03-mobile-environment.md).
 */
export const env = Object.freeze({
  appEnv: (extra.appEnv ?? 'development') as AppEnv,
  isProduction: extra.appEnv === 'production',
  buildNumber: Number(extra.buildNumber ?? 1),
  appVersion: Constants.expoConfig?.version ?? '0.0.0',
  apiUrl: required('apiUrl', extra.apiUrl),
  webUrl: required('webUrl', extra.webUrl),
  sentryDsn: extra.sentryDsn ?? '',
  r2Hostname: extra.r2Hostname ?? '',
  google: {
    iosClientId: extra.googleIosClientId ?? '',
    androidClientId: extra.googleAndroidClientId ?? '',
    webClientId: extra.googleWebClientId ?? '',
  },
  platform: Platform.OS === 'ios' ? ('ios' as const) : ('android' as const),
});

export const WEB_HOSTNAME = (() => {
  try {
    return new URL(env.webUrl).hostname;
  } catch {
    return 'www.khilonajunction.com';
  }
})();
