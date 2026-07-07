# Color System

## Named families

| Token | Psychology | Usage |
|-------|------------|-------|
| `joy` | Warm, playful CTA | Buttons, prices, brand moments |
| `trust` | Parent confidence | Links, info, header logo accent |
| `spark` | Energetic highlights | Promos, badges |
| `wonder` | Premium featured | Featured tags, magic moments |
| `forest` | Success, safety | In stock, verified |
| `sunrise` | Caution | Low stock |
| `ember` | Danger | Errors, out of stock |
| `sky` | Informational | Hints, tooltips |

## Surfaces

| Token | Usage |
|-------|-------|
| `surface-cloud` | Page background |
| `surface-snow` | Cards, modals |
| `surface-mist` | Muted panels |
| `surface-midnight` | Dark mode background |

## Tailwind

```html
<button class="bg-joy-700 text-white">Shop now</button>
<a class="text-trust-600">Learn more</a>
<div class="bg-surface-cloud">...</div>
```

## Compatibility

`bg-primary` maps to `joy-700` for WCAG AA. Prefer named tokens in new code.
