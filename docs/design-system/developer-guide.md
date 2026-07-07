# Developer Guide

## Adding a component

1. Create in `packages/ui/src/components/`
2. Export subpath in `packages/ui/package.json`
3. Add Storybook story in `packages/ui/src/stories/`
4. Document in `docs/design-system/components.md`

## shadcn CLI

```bash
cd packages/ui && npx shadcn@latest add dialog
```

Config: `packages/ui/components.json`

## Styling

Use `cn()` from `@repo/ui/utils` and CVA for variants. Reference tokens only — no raw hex in components.

## Testing

```bash
pnpm --filter @repo/ui typecheck
pnpm --filter @repo/ui storybook
```
