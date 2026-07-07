# Dark Mode

## Behavior

`ThemeProvider` supports `light`, `dark`, and `system` (auto).

```tsx
import { ThemeProvider } from '@repo/ui/theme-provider';

<ThemeProvider defaultTheme="system" enableSystem>
  {children}
</ThemeProvider>
```

## Toggle

`ThemeToggle` component for header/settings placement.

## Testing

Verify every component in Storybook with both themes. No invisible borders or low-contrast muted text in dark mode.
