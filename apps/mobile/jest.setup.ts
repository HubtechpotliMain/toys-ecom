/* eslint-disable @typescript-eslint/no-require-imports */
// ── Native module doubles ───────────────────────────────────────────────────
// Everything that touches the OS is replaced with an in-memory stand-in so
// unit/integration tests run in plain Node.

const mockSecureStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockSecureStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => {
    mockSecureStore.set(k, v);
  }),
  deleteItemAsync: jest.fn(async (k: string) => {
    mockSecureStore.delete(k);
  }),
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY',
}));

const mockMmkv = new Map<string, string>();
jest.mock('react-native-mmkv', () => ({
  MMKV: class {
    getString(k: string) {
      return mockMmkv.get(k);
    }
    set(k: string, v: string) {
      mockMmkv.set(k, String(v));
    }
    delete(k: string) {
      mockMmkv.delete(k);
    }
    contains(k: string) {
      return mockMmkv.has(k);
    }
    getAllKeys() {
      return [...mockMmkv.keys()];
    }
    clearAll() {
      mockMmkv.clear();
    }
  },
  createMMKV: () => ({
    getString: (k: string) => mockMmkv.get(k),
    set: (k: string, v: string) => mockMmkv.set(k, String(v)),
    remove: (k: string) => mockMmkv.delete(k),
    delete: (k: string) => mockMmkv.delete(k),
    contains: (k: string) => mockMmkv.has(k),
    getAllKeys: () => [...mockMmkv.keys()],
    clearAll: () => mockMmkv.clear(),
  }),
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: {
      extra: {
        appEnv: 'development',
        buildNumber: 1,
        apiUrl: 'http://api.test/v1',
        webUrl: 'https://www.khilonajunction.com',
        sentryDsn: '',
        r2Hostname: '',
      },
      version: '1.0.0',
    },
  },
}));

jest.mock('expo-application', () => ({
  getAndroidId: () => 'android-test-device-id',
  getIosIdForVendorAsync: async () => 'ios-test-device-id',
  nativeApplicationVersion: '1.0.0',
  nativeBuildVersion: '1',
}));

jest.mock('expo-device', () => ({ isDevice: true, modelName: 'Test', osName: 'Android', osVersion: '15' }));

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => () => undefined),
  fetch: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
  useNetInfo: () => ({ isConnected: true, isInternetReachable: true }),
}));

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  getExpoPushTokenAsync: jest.fn(async () => ({ data: 'ExponentPushToken[testtesttesttest]' })),
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  addPushTokenListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  AndroidImportance: { HIGH: 4, DEFAULT: 3 },
}));

jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  captureException: jest.fn(),
  captureMessage: jest.fn(),
  addBreadcrumb: jest.fn(),
  setUser: jest.fn(),
  setTag: jest.fn(),
  wrap: (c: unknown) => c,
  reactNavigationIntegration: () => ({}),
  startSpan: (_o: unknown, fn: (s: unknown) => unknown) => fn({ end: () => undefined }),
}));

jest.mock('expo-router', () => {
  const React = require('react');
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true, navigate: jest.fn() };
  return {
    __esModule: true,
    router,
    useRouter: () => router,
    useLocalSearchParams: () => ({}),
    useSegments: () => [],
    usePathname: () => '/',
    useFocusEffect: (cb: () => void) =>
      React.useEffect(() => {
        cb();
      }, [cb]),
    Link: ({ children }: { children: unknown }) => children,
    Stack: Object.assign(({ children }: { children: unknown }) => children, { Screen: () => null }),
    Tabs: Object.assign(({ children }: { children: unknown }) => children, { Screen: () => null }),
    Redirect: () => null,
    SplashScreen: { preventAutoHideAsync: jest.fn(), hideAsync: jest.fn() },
  };
});

jest.mock('react-native-cashfree-pg-sdk', () => ({
  CFPaymentGatewayService: {
    setCallback: jest.fn(),
    removeCallback: jest.fn(),
    doPayment: jest.fn(),
  },
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  selectionAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Error: 'error', Warning: 'warning' },
}));

// Reset in-memory stores between tests.
afterEach(() => {
  mockSecureStore.clear();
  mockMmkv.clear();
});
