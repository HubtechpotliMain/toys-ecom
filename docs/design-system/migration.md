# Migration Guide

## Checklist per app

### apps/web

- [x] Import `@repo/ui/globals.css`
- [x] Wrap with `ThemeProvider`
- [ ] Replace `text-green-600` → `text-success`
- [ ] Replace `text-red-600` → `text-destructive`
- [ ] Use `@repo/ui` patterns for EmptyState, CartDrawer sheet

### apps/admin

- [x] Import `@repo/ui/globals.css`
- [x] Wrap with `ThemeProvider`
- [ ] Import DataTable from `@repo/ui/data-table`
- [ ] Use FormInput from `@repo/ui/form-input`

## ESLint

Avoid raw Tailwind color utilities (`text-green-*`, `bg-blue-*`) in `apps/`. Use semantic tokens.

## Deprecations

App-local copies of extracted components become thin re-exports during transition, then removed.
