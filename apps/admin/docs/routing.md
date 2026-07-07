# apps/admin — Routing

## Structure

```
app/
├── layout.tsx
├── page.tsx                    # Redirect to dashboard
├── (auth)/
│   ├── layout.tsx
│   └── login/page.tsx
└── (dashboard)/
    ├── layout.tsx              # Sidebar + header
    ├── dashboard/page.tsx
    ├── products/page.tsx
    ├── products/new/page.tsx
    ├── products/[id]/edit/page.tsx
    ├── categories/page.tsx
    ├── brands/page.tsx
    ├── collections/page.tsx
    ├── orders/page.tsx
    ├── customers/page.tsx
    ├── inventory/page.tsx
    ├── reviews/page.tsx
    ├── blogs/page.tsx
    ├── banners/page.tsx
    ├── seo/page.tsx
    ├── support/page.tsx
    ├── notifications/page.tsx
    ├── reports/page.tsx
    ├── settings/page.tsx
    ├── roles/page.tsx
    └── ...
```

## Conventions

- All dashboard routes behind auth middleware
- `(dashboard)` group provides shared sidebar layout
- Dynamic `[id]` for edit pages
- `new/` subfolder for create pages

## Middleware

`middleware.ts` checks for `admin_token` cookie. Redirects to `/login` if missing.

## Noindex

All admin routes must include `robots: { index: false }` in metadata.
