# Developer Guide

## When to use which color

| Need | Token |
|------|-------|
| Primary CTA | `bg-joy-700` |
| Links | `text-trust-600` |
| Page bg | `bg-surface-cloud` |
| Card | `bg-surface-snow shadow-soft` |
| Success | `text-forest-600` |
| Error | `text-ember-600` |

## Imports

```tsx
import { ProductCard } from '@repo/ui/patterns/product-card';
import { productCardHover } from '@repo/ui/motion';
```

## Compatibility

`bg-primary` still works (maps to joy). New code should use brand names.
