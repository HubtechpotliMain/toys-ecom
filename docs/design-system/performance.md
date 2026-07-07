# Performance

## Bundle

- Subpath exports (`@repo/ui/button`) enable tree-shaking
- Charts lazy-loaded via dynamic import in Phase 5
- Framer Motion only in components that need it

## CLS

- Skeleton loaders match final layout dimensions
- Images use explicit aspect ratios
- Font `display: swap` via next/font

## Code splitting

Heavy patterns (DataTable, Charts) are separate entry points.
