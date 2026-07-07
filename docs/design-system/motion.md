# Motion

Use Framer Motion via `@repo/ui/motion` presets. Durations from `packages/config/tokens/motion.ts`:

- **fast** — 150ms (hover, micro)
- **normal** — 250ms (dialogs, toasts)
- **slow** — 400ms (page transitions)

## Rules

- Never animate layout-critical properties without `layout` awareness
- Respect `prefers-reduced-motion` (handled in globals.css)
- Stagger lists at 50ms children
- No bounce on data tables or forms
