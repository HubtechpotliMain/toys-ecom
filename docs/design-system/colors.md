# Colors

## Brand primary (coral)

Warm coral `#E85D4C` — playful CTA, not aggressive red. Full 50–900 scale in `packages/config/tokens/colors.ts`.

## Semantic usage

| Token | Light | Usage |
|-------|-------|-------|
| `bg-background` | Warm white | Page background |
| `bg-card` | White | Cards, modals |
| `text-foreground` | Near black | Body text |
| `text-muted-foreground` | Gray | Secondary text |
| `bg-primary` | Coral | Primary CTA |
| `text-accent-foreground` | Trust blue | Links |
| `bg-success` | Green | In stock, success |
| `bg-warning` | Amber | Low stock |
| `bg-destructive` | Red | Errors |
| `bg-info` | Blue | Informational |

## shadcn mapping

KJ tokens map to shadcn semantic slots so existing `bg-primary` usage works across apps without page changes.

## Contrast

Validated in `packages/config/tokens/contrast.test.ts` for WCAG AA pairs.
