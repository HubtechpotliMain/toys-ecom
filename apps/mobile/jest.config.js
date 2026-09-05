/** @type {import('jest').Config} */
// Packages that ship untranspiled ESM/JSX and must run through Babel.
const TRANSFORM_ALLOWLIST = [
  '(jest-)?react-native',
  '@react-native(-community)?',
  'expo(nent)?',
  '@expo(nent)?/.*',
  '@expo-google-fonts/.*',
  'react-navigation',
  '@react-navigation/.*',
  'expo-router',
  '@sentry/react-native',
  '@shopify/flash-list',
  'react-native-reanimated',
  'react-native-worklets',
  '@gorhom/bottom-sheet',
  'react-native-mmkv',
  'react-native-cashfree-pg-sdk',
  'cashfree-pg-api-contract',
  '@react-native-google-signin/.*',
  '@repo/.*',
].join('|');

module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['./jest.setup.ts'],
  testMatch: ['<rootDir>/src/**/__tests__/**/*.test.[jt]s?(x)', '<rootDir>/src/**/*.test.[jt]s?(x)'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  // pnpm keeps real files under node_modules/.pnpm/<pkg>/node_modules/<name>.
  // The first lookahead skips the '.pnpm' hop so the allowlist is evaluated
  // against the real package name; Jest maps '/' to both path separators.
  transformIgnorePatterns: [`node_modules/(?!\\.pnpm/)(?!(${TRANSFORM_ALLOWLIST}))`],
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/*.d.ts', '!src/**/__tests__/**'],
  coverageThreshold: {
    global: { lines: 30, statements: 30 },
  },
  testTimeout: 15000,
};
