import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: false,
    environment: 'node',
    include: ['test/**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'html', 'lcov'],
      reportsDirectory: './coverage',
      all: false,
      thresholds: {
        lines: 70,
        branches: 60,
        functions: 65,
        statements: 70,
      },
      include: [
        'src/modules/quality/**/*.ts',
        'src/modules/security/engines/**/*.ts',
        'src/modules/security/security.constants.ts',
        'src/modules/ops/**/*.ts',
      ],
      exclude: ['**/*.spec.ts', '**/index.ts'],
    },
  },
});
