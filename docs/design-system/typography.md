# Typography

## Font families

| Role | Variable | Font |
|------|----------|------|
| Display | `--font-display` | DM Sans |
| Body | `--font-sans` | Inter |
| Mono | `--font-mono` | JetBrains Mono |

Load via `next/font` in app layouts. Headings use `font-display` by default in `globals.css`.

## Scale

| Class | Size | Usage |
|-------|------|-------|
| `text-display-xl` | 48px | Hero |
| `text-display-lg` | 36px | Section headers |
| `text-heading-lg` | 24px | Page titles |
| `text-heading-md` | 20px | Card titles |
| `text-body-lg` | 18px | Lead |
| `text-body-md` | 16px | Body |
| `text-body-sm` | 14px | Captions |
| `text-label` | 12px | Labels, badges |

## Rules

- Max 2 weights per screen section
- Line height 1.5–1.6 for body
- No arbitrary `text-[13px]` in apps
