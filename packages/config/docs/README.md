# packages/config — Tooling Configuration

**Purpose:** Shared ESLint, TypeScript, and Tailwind configurations  
**Consumers:** All apps and packages

---

## Responsibilities

- ESLint rules per app type (Next.js, NestJS)
- TypeScript `tsconfig` base configurations
- Tailwind CSS preset with Khilona Junction design tokens

---

## Structure

```
packages/config/
  eslint/
    base.js
    next.js
    nestjs.js
  typescript/
    base.json
    nextjs.json
    nestjs.json
  tailwind/
    tailwind.config.ts    # KJ design tokens
```

---

## Usage

Apps extend configs in their own config files:

```json
// apps/web/tsconfig.json
{ "extends": "@repo/config/typescript/nextjs.json" }
```

```javascript
// apps/web/eslint.config.mjs
import nextConfig from '@repo/config/eslint/next';
```

---

## Best Practices

- Change config here; all apps inherit
- Test config changes across all apps before merging
- Document breaking config changes in PR

---

## Future Improvements

- Khilona Junction Tailwind preset with full design tokens (Phase 2)
- Shared Prettier config (currently root-level)

See [standards.md](standards.md).
