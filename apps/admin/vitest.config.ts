import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  // Match Next's JSX handling so component tests don't need a React import.
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'node',
    // .tsx is included so React components can be mounted in jsdom via a
    // per-file `@vitest-environment jsdom` docblock.
    include: ['lib/**/*.test.ts', 'components/**/*.test.ts', 'components/**/*.test.tsx', 'app/**/*.test.tsx'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
    /**
     * TipTap extensions reach ProseMirror through two specifiers — some import
     * `@tiptap/pm/state`, others `prosemirror-state` — which Node resolves to
     * two separate module instances. Each instance keeps its own plugin-key
     * registry, so both mint the key `plugin$` and ProseMirror rejects the
     * second with "Adding different instances of a keyed plugin". Webpack
     * dedupes these in the real app; the test runner has to be told to.
     */
    dedupe: [
      'prosemirror-state',
      'prosemirror-view',
      'prosemirror-model',
      'prosemirror-transform',
      'prosemirror-keymap',
      'prosemirror-commands',
      '@tiptap/core',
      '@tiptap/pm',
    ],
  },
});
