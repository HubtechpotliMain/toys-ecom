# packages/config — Standards

## Rules

- Config changes affect all apps — test thoroughly
- No app-specific overrides unless documented
- Version pin ESLint plugins for consistency

## Tailwind Tokens

Design tokens from [Design Language](../../../docs/design/design-language.md) will be added to `tailwind/tailwind.config.ts` in Phase 2.

## TypeScript

- `strict: true` in all base configs
- `noUncheckedIndexedAccess: true` (recommended)
- Path aliases defined per app, not in shared config

See [Engineering Standards](../../../docs/engineering/standards.md).
