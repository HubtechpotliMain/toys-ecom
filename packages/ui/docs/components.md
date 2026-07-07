# packages/ui — Components

## Available Components

Located in `src/components/`:

| Component | File | Usage |
|-----------|------|-------|
| Button | `button.tsx` | Primary, secondary, ghost, destructive variants |
| Input | `input.tsx` | Text inputs with label support |
| Card | `card.tsx` | Content containers |
| Dialog | `dialog.tsx` | Modals and confirmations |
| Table | `table.tsx` | Data tables (admin) |
| Badge | `badge.tsx` | Status and age badges |
| Skeleton | `skeleton.tsx` | Loading placeholders |
| Toast | `toast.tsx` | Notifications |
| Select | `select.tsx` | Dropdown selects |
| Tabs | `tabs.tsx` | Tab navigation |

## Planned KJ-Specific Components

These will be added during Phase 2 storefront build:

- `ProductCard` — catalog product display
- `MegaNav` — mega navigation panel
- `AgeBadge` — age range indicator
- `PriceDisplay` — MRP, sale price, GST
- `RatingStars` — review rating display
- `ImageGallery` — PDP image carousel

## Conventions

- PascalCase file and component names
- Props interface: `{Component}Props`
- Forward refs where needed for form integration
- Export from package index
