# apps/web — Accessibility

## Standard

WCAG 2.2 AA minimum. Lighthouse Accessibility target: **100**.

## Requirements

| Area | Implementation |
|------|----------------|
| Semantic HTML | `<nav>`, `<main>`, `<article>`, heading hierarchy |
| Keyboard | All interactive elements focusable; logical tab order |
| Focus | Visible focus rings (`--kj-ring` token) |
| Images | Alt text on all product images (AI-assisted, human-approved) |
| Forms | Labels associated with inputs; errors announced |
| Color | 4.5:1 contrast for text; don't rely on color alone |
| Motion | Respect `prefers-reduced-motion` |
| Touch | 44×44px minimum touch targets |
| Screen readers | `aria-label` on icon buttons; live regions for cart updates |

## Component Checklist

- [ ] Product cards: accessible name includes product title and price
- [ ] Mega nav: keyboard navigable with arrow keys
- [ ] Cart: quantity changes announced to screen readers
- [ ] Checkout: error summary at top of form
- [ ] Modals: focus trap and return focus on close

## Testing

- axe-core in Playwright E2E (planned)
- Manual keyboard-only testing per release
- Screen reader testing (VoiceOver/NVDA) for critical flows

See [Design Language](../../../docs/design/design-language.md).
