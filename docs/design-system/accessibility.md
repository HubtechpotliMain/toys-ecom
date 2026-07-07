# Accessibility

## WCAG AA

All semantic color pairs validated in contrast tests. Minimum contrast 4.5:1 for body text, 3:1 for large text.

## Keyboard

- All interactive elements focusable
- Visible focus ring via `ring-ring`
- Dialog traps focus; Escape closes

## Touch

Minimum target **44×44px** — Button default height `h-11`.

## Screen readers

- Use semantic HTML and `aria-label` on icon-only buttons
- Form fields linked via `Label` + `htmlFor`
- Live regions for toast notifications

## Reduced motion

Global CSS disables animations when `prefers-reduced-motion: reduce`.
