# Colors

> Constitution: [`docs/design/KHILONA_DESIGN_CONSTITUTION.md`](../design/KHILONA_DESIGN_CONSTITUTION.md)

## Storefront retail (SoT)

| Role | Token | Hex / notes |
|------|-------|-------------|
| Accent / primary CTA | `spark-500` / `bg-primary` | **Khilona Yellow** `#FFD400` — emphasis only |
| Page background | `surface-cloud` | Warm cream `#FAF6EE` |
| Cream band | `surface-cream` | `#FFF8DC` |
| Cards | `surface-snow` | `#FFFFFF` |
| Text | `surface-ink` | `#111827` |
| Secondary text | `surface-ink-muted` | `#6B7280` |
| Joy (orange) | `joy-*` | Supporting warmth / sale energy — not default chrome |
| Trust (navy) | `trust-*` | Confidence, secondary links |

Admin overrides primary/surfaces via `apps/admin/app/admin-theme.css` — do not change storefront globals for admin.

## Semantic usage

| Token | Usage |
|-------|-------|
| `bg-background` | Page background (cream) |
| `bg-card` | Cards, modals |
| `text-foreground` | Body text |
| `text-muted-foreground` | Secondary text |
| `bg-primary` | Primary CTA (Khilona Yellow + dark text) |
| `bg-success` | In stock, success |
| `bg-warning` | Low stock (sunrise amber) |
| `bg-destructive` | Errors |
| `bg-info` | Informational |

## Contrast

Validated in `packages/config/tokens/contrast.test.ts` for WCAG AA pairs. Yellow primary uses dark foreground for contrast.
