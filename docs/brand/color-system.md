# Color System

## Named families

| Token | Psychology | Usage |
|-------|------------|-------|
| `joy` | Warm, playful CTA | **Primary** buttons, Add to Cart, Checkout, prices, brand moments |
| `trust` | Parent confidence | Links, info, header logo accent |
| `spark` | Energetic highlights | **Secondary accent only** — sale / limited badges, optional Buy Now (never primary ATC) |
| `wonder` | Premium featured | Featured tags, magic moments |
| `forest` | Success, safety | In stock, verified, New badges, discount % |
| `sunrise` | Caution | Low stock |
| `ember` | Danger | Errors, out of stock |
| `sky` | Informational | Hints, tooltips |

## Commerce accents (storefront)

| Element | Token / color |
|---------|----------------|
| Add to Cart / Checkout / primary CTA | `joy-600` / `joy-700` |
| Wishlist active | red heart fill |
| Sale / Limited badge | `spark-400` ≈ **#FACC15** with dark ink |
| Bestseller badge | joy orange |
| New badge | `forest` green |
| Discount % | `forest` green |
| Buy Now (PDP / sticky) | yellow secondary (`spark-400` + dark text) |

Do **not** use solid yellow marketplace bands for footers or primary CTAs.

## Surfaces

| Token | Usage |
|-------|-------|
| `surface-cloud` | Page background |
| `surface-snow` | Cards, modals |
| `surface-mist` | Muted panels |
| `surface-midnight` | Dark mode background |

## Tailwind

```html
<button class="bg-joy-600 text-white">Add to Cart</button>
<button class="bg-spark-400 text-surface-ink">Buy Now</button>
<a class="text-trust-600">Learn more</a>
<div class="bg-surface-cloud">...</div>
```

## Compatibility

`bg-primary` maps to `joy-700` for WCAG AA. Prefer named tokens in new code.
