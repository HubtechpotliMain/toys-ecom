import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  // Match Next's JSX handling so component tests don't need a React import.
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'node',
    // .tsx is included so React components can be mounted in jsdom via a
    // per-file `@vitest-environment jsdom` docblock (see OtpField.test.tsx).
    include: ['lib/**/*.test.ts', 'components/**/*.test.ts', 'components/**/*.test.tsx', 'hooks/**/*.test.ts', 'hooks/**/*.test.tsx', 'app/**/*.test.tsx'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
