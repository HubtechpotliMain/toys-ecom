# Design Tokens

All tokens are defined in [`packages/config/tokens/`](../../packages/config/tokens/) and consumed via Tailwind + CSS variables in [`packages/ui/src/globals.css`](../../packages/ui/src/globals.css).

## Categories

| Category | File | CSS / Tailwind |
|----------|------|----------------|
| Colors | `colors.ts` | `--kj-*`, `bg-primary`, `text-success` |
| Typography | `typography.ts` | `text-display-xl`, `font-display` |
| Spacing | `spacing.ts` | `p-4`, `gap-6` (4px base) |
| Radius | `radius.ts` | `rounded-card`, `rounded-button` |
| Shadows | `shadows.ts` | `shadow-sm`, `shadow-md` |
| Motion | `motion.ts` | Framer presets, `duration-*` |
| Z-index | `z-index.ts` | `z-modal`, `z-toast` |
| Breakpoints | `breakpoints.ts` | `sm:`, `lg:`, containers |
| Opacity | `opacity.ts` | overlays, glass |
| Blur | `blur.ts` | `backdrop-blur-glass` |

## Import in TypeScript

```ts
import { primary, spacing, zIndex } from '@repo/config/tokens';
```

## Rules

1. Never hardcode hex in `apps/` — use semantic Tailwind classes
2. Extend tokens in `packages/config` before adding one-off styles
3. Run contrast tests: `pnpm --filter @repo/config test`
