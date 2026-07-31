# Khilona Junction — Enterprise Design System

> **Constitution (supersedes conflicts):** [`docs/design/KHILONA_DESIGN_CONSTITUTION.md`](../design/KHILONA_DESIGN_CONSTITUTION.md)

The EDS powers every application in this monorepo. **Storefront** and **admin** share tokens and typography but use **intentionally different** visual systems (see constitution — Dual design systems).

## Principles

- **Less but better** — whitespace is premium; every component has purpose
- **Token-first** — no hardcoded colors or arbitrary spacing in apps
- **Accessible** — WCAG AA contrast, 44px touch targets, keyboard navigation
- **Consistent** — Apple polish, Stripe clarity, Linear motion discipline
- **Anti-template** — never ship default shadcn chrome or identical card grids

## Quick start

```tsx
import '@repo/ui/globals.css';
import { Button } from '@repo/ui/button';
import { ThemeProvider } from '@repo/ui/theme-provider';
```

Tokens live in [`packages/config/tokens/`](../../packages/config/tokens/). Brand brief: [`docs/design/KHILONA_DESIGN_CONSTITUTION.md`](../design/KHILONA_DESIGN_CONSTITUTION.md).

Admin theme override: [`apps/admin/app/admin-theme.css`](../../apps/admin/app/admin-theme.css).

## Documentation

| Doc | Topic |
|-----|-------|
| [tokens.md](./tokens.md) | All token categories |
| [colors.md](./colors.md) | Color scales and semantics |
| [typography.md](./typography.md) | Type scale |
| [spacing-grid.md](./spacing-grid.md) | Spacing, breakpoints, grid |
| [components.md](./components.md) | Component catalog |
| [patterns.md](./patterns.md) | Cards, tables, empty states |
| [motion.md](./motion.md) | Animation guidelines |
| [glass.md](./glass.md) | Glassmorphism rules |
| [accessibility.md](./accessibility.md) | WCAG, focus, touch |
| [dark-mode.md](./dark-mode.md) | Theme behavior |
| [performance.md](./performance.md) | Bundle and CLS |
| [developer-guide.md](./developer-guide.md) | Adding components |
| [migration.md](./migration.md) | App migration checklist |

## Storybook

```bash
pnpm --filter @repo/ui storybook
```
