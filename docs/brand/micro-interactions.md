# Micro-interactions

## Product card choreography

1. Hover card → `shadow-lift`, translate Y -4px
2. Image → scale 1.04 over 300ms
3. Wishlist icon → fade in top-right
4. Quick-add button → fade in bottom (optional)

Implemented in `@repo/ui/patterns/product-card` via `productCardHover` motion preset.

## Forms

- Focus ring: `ring-joy-500/30`
- Error shake: subtle horizontal nudge (future)
- Success: checkmark fade on submit
