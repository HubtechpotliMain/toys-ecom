// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'android/*', 'ios/*', '.expo/*', 'coverage/*', 'node_modules/*'],
  },
  {
    rules: {
      // Tokens are the only place a raw hex colour belongs; screens must use the theme.
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: '@repo/database', message: 'Server-only package — never import in the app.' },
            { name: 'react-native/Libraries/Storage/AsyncStorage', message: 'Use SecureStore for secrets, MMKV for cache.' },
          ],
          patterns: [
            { group: ['@repo/utils/src/*'], message: 'Import pure helpers from @/core/utils instead.' },
          ],
        },
      ],
    },
  },
]);
