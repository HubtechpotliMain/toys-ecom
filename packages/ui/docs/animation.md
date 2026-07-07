# packages/ui — Animation

## Library

Framer Motion used in consuming apps (`apps/web`), not in primitive components.

Primitives use CSS transitions only:

```css
transition: color 150ms, background-color 150ms, box-shadow 150ms;
```

## Motion Principles

From [Design Language](../../../docs/design/design-language.md):

- Duration: 150–300ms micro, 300–500ms page transitions
- Easing: `cubic-bezier(0.4, 0, 0.2, 1)`
- Respect `prefers-reduced-motion`

## Patterns in Apps

| Pattern | Where |
|---------|-------|
| Skeleton shimmer | `Skeleton` component + CSS animation |
| Page transition | Framer Motion `AnimatePresence` in layouts |
| Add to cart bounce | Framer Motion in `apps/web` |
| Toast slide-in | CSS transform in `Toast` component |

## Performance

Animations must not block interaction or cause layout shift (CLS < 0.05).
