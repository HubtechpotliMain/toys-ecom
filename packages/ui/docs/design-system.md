# packages/ui — Design System Reference

Implemented. See the full hub: [`docs/design-system/README.md`](../../../docs/design-system/README.md)

## Token Application

| Token | Tailwind Class | Usage |
|-------|----------------|-------|
| KJ primary (WCAG AA) | `bg-primary` | CTAs |
| `--kj-bg` | `bg-background` | Page background |
| `--kj-surface` | `bg-card` | Cards |
| `--kj-radius-card` | `rounded-card` | Cards |
| `--kj-radius-button` | `rounded-button` | Buttons, inputs |

## Customization Status

| Area | Status |
|------|--------|
| Color tokens | Implemented |
| Typography | Implemented |
| Component radius/shadows | Implemented |
| Dark mode | Implemented (`ThemeProvider`) |

## shadcn/ui

Components in `src/components/`. Config: `components.json`. Add via:

```bash
cd packages/ui && npx shadcn@latest add <component>
```
