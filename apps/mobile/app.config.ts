import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Khilona Junction — Expo app configuration.
 *
 * Environment is selected by EAS build profile (eas.json) through
 * APP_ENV = development | staging | production. Everything read here is
 * public configuration; secrets never enter this file or the bundle
 * (docs/mobile/03-mobile-environment.md).
 */
type AppEnv = 'development' | 'staging' | 'production';

const APP_ENV = ((process.env.APP_ENV as AppEnv | undefined) ?? 'development') as AppEnv;

const BUNDLE_ID = 'com.khilonajunction.app';
const SCHEME = 'khilonajunction';
const WEB_HOST = 'www.khilonajunction.com';

/** Non-production builds get their own id so all three can coexist on one device. */
const bundleIdFor = (env: AppEnv) =>
  env === 'production' ? BUNDLE_ID : env === 'staging' ? `${BUNDLE_ID}.staging` : `${BUNDLE_ID}.dev`;

const nameFor = (env: AppEnv) =>
  env === 'production' ? 'Khilona Junction' : env === 'staging' ? 'Khilona (Staging)' : 'Khilona (Dev)';

/** Integer build number used by the API's forced-update gate (MOBILE_MIN_SUPPORTED_BUILD). */
const BUILD_NUMBER = Number(process.env.APP_BUILD_NUMBER ?? '1');

/** EAS project (public identifier; linked with `eas init` to the techpotli account). */
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID ?? '13b832df-ea16-4ab4-b070-d8c88b34cf74';
const EAS_OWNER = 'techpotli';
const VERSION = '1.0.0';

const defaults: Record<AppEnv, { apiUrl: string; webUrl: string }> = {
  development: { apiUrl: 'http://localhost:3001/v1', webUrl: 'http://localhost:3000' },
  staging: { apiUrl: 'https://staging-api.khilonajunction.com/v1', webUrl: 'https://staging.khilonajunction.com' },
  production: { apiUrl: 'https://api.khilonajunction.com/v1', webUrl: `https://${WEB_HOST}` },
};

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: nameFor(APP_ENV),
  slug: 'khilona-junction',
  owner: EAS_OWNER,
  version: VERSION,
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: SCHEME,
  userInterfaceStyle: 'light',
  runtimeVersion: { policy: 'appVersion' },
  updates: {
    // EAS Update URL is derived from the project id once `eas init` has run.
    url: `https://u.expo.dev/${EAS_PROJECT_ID}`,
    fallbackToCacheTimeout: 0,
    checkAutomatically: 'ON_LOAD',
  },
  assetBundlePatterns: ['**/*'],
  ios: {
    bundleIdentifier: bundleIdFor(APP_ENV),
    buildNumber: String(BUILD_NUMBER),
    supportsTablet: false,
    associatedDomains: [`applinks:${WEB_HOST}`, `webcredentials:${WEB_HOST}`],
    usesAppleSignIn: true,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      NSCameraUsageDescription: 'Take a photo to attach to your product review.',
      NSPhotoLibraryUsageDescription: 'Choose a photo to attach to your product review.',
      UIBackgroundModes: ['remote-notification'],
      LSApplicationQueriesSchemes: ['upi', 'phonepe', 'tez', 'paytmmp', 'bhim', 'credpay'],
    },
    entitlements: {
      'aps-environment': APP_ENV === 'production' ? 'production' : 'development',
    },
  },
  android: {
    package: bundleIdFor(APP_ENV),
    versionCode: BUILD_NUMBER,
    adaptiveIcon: {
      foregroundImage: './assets/images/adaptive-icon.png',
      backgroundColor: '#FFD400',
    },
    softwareKeyboardLayoutMode: 'resize',
    allowBackup: false,
    permissions: ['android.permission.POST_NOTIFICATIONS', 'android.permission.VIBRATE'],
    blockedPermissions: [
      // expo-image-picker declares RECORD_AUDIO for video capture; the app only picks photos.
      'android.permission.RECORD_AUDIO',
      'android.permission.READ_PHONE_STATE',
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_COARSE_LOCATION',
    ],
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: [
          { scheme: 'https', host: WEB_HOST, pathPrefix: '/products' },
          { scheme: 'https', host: WEB_HOST, pathPrefix: '/product' },
          { scheme: 'https', host: WEB_HOST, pathPrefix: '/categories' },
          { scheme: 'https', host: WEB_HOST, pathPrefix: '/category' },
          { scheme: 'https', host: WEB_HOST, pathPrefix: '/brands' },
          { scheme: 'https', host: WEB_HOST, pathPrefix: '/collections' },
          { scheme: 'https', host: WEB_HOST, pathPrefix: '/explore' },
          { scheme: 'https', host: WEB_HOST, pathPrefix: '/search' },
          { scheme: 'https', host: WEB_HOST, pathPrefix: '/account/orders' },
          { scheme: 'https', host: WEB_HOST, pathPrefix: '/wishlist' },
          { scheme: 'https', host: WEB_HOST, pathPrefix: '/cart' },
          { scheme: 'https', host: WEB_HOST, pathPrefix: '/track-order' },
          { scheme: 'https', host: WEB_HOST, pathPrefix: '/pages' },
          { scheme: 'https', host: WEB_HOST, pathPrefix: '/policies' },
        ],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-apple-authentication',
    'expo-web-browser',
    [
      'expo-splash-screen',
      {
        image: './assets/images/splash-icon.png',
        imageWidth: 180,
        resizeMode: 'contain',
        backgroundColor: '#FFFBEA',
      },
    ],
    [
      'expo-notifications',
      {
        icon: './assets/images/notification-icon.png',
        color: '#F97316',
        defaultChannel: 'orders',
      },
    ],
    [
      'expo-image-picker',
      {
        photosPermission: 'Choose a photo to attach to your product review.',
        cameraPermission: 'Take a photo to attach to your product review.',
      },
    ],
    [
      'expo-build-properties',
      {
        android: {
          usesCleartextTraffic: APP_ENV === 'development',
          enableProguardInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
        },
        ios: { deploymentTarget: '16.4' },
      },
    ],
    [
      '@sentry/react-native/expo',
      {
        // Source-map upload only runs when SENTRY_AUTH_TOKEN is present in EAS secrets.
        organization: process.env.SENTRY_ORG ?? 'khilona-junction',
        project: process.env.SENTRY_PROJECT ?? 'mobile',
      },
    ],
    [
      '@react-native-google-signin/google-signin',
      {
        iosUrlScheme: process.env.GOOGLE_IOS_URL_SCHEME ?? 'com.googleusercontent.apps.REPLACE_WITH_IOS_CLIENT_ID',
      },
    ],
  ],
  experiments: { typedRoutes: true },
  extra: {
    appEnv: APP_ENV,
    buildNumber: BUILD_NUMBER,
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? defaults[APP_ENV].apiUrl,
    webUrl: process.env.EXPO_PUBLIC_WEB_URL ?? defaults[APP_ENV].webUrl,
    sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',
    r2Hostname: process.env.EXPO_PUBLIC_R2_HOSTNAME ?? '',
    googleIosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '',
    googleAndroidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? '',
    googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '',
    eas: { projectId: EAS_PROJECT_ID },
  },
});
