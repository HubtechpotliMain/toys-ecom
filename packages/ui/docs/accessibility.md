# packages/ui — Accessibility

## Standards

WCAG 2.2 AA on all components. Target: Lighthouse Accessibility 100.

## Component Requirements

| Component | A11y Features |
|-----------|---------------|
| Button | Focus ring, disabled state, `aria-disabled` |
| Dialog | Focus trap, `aria-modal`, escape to close |
| Input | Associated label, error `aria-describedby` |
| Select | Keyboard navigation, `aria-expanded` |
| Table | `<th scope>`, caption for data tables |
| Toast | `role="status"` or `role="alert"` |

## Testing

- Keyboard-only navigation for all interactive components
- axe-core checks in consuming app E2E tests
- Screen reader testing for Dialog and form components

See [apps/web/docs/accessibility.md](../../../apps/web/docs/accessibility.md).
